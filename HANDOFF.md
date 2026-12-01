# 秘封的列车旅行 · Antigravity 状态交接文档

> 面向 **Antigravity** 接管与后续迭代的单一事实源。项目是一个无网络依赖的离线单文件 HTML 动态壁纸与交互式 3D 观景铁路（北海道秋日 · 大雪山旭岳），同时提供 **WebGL** 主渲染路径与 **Canvas 2D** 软件回退路径，支持普通桌面浏览器和 **Wallpaper Engine** 网页壁纸宿主。

---

## 1. 仓库结构与文件职责

当前仓库已完成“删除 > 简化”清理（移除原 `docs/`、`verification/`、`dist/Hifuu-Train/` 及 5 个一次性验收/勘测脚本），保留的全部文件均有明确用途：

### `src/`（源码、配置与离线烘焙贴图）

| 类别 | 文件 | 用途 |
|---|---|---|
| 唯一模板 | `page.html` | 页面骨架与样式；`tools/assemble.py` 替换 `@@PRESETS@@`、`@@SKY_IMAGES@@`、`/*@@SOURCES@@*/` 生成离线单文件 |
| 唯一天空配置 | `sky-presets.json` | 3 套天空预设（时段、色板、太阳角、星野增益、渲染照明与树影底色）的单一事实源 |
| 默认壁纸封面 | `preview.jpg` | `--wallpaper-dir` 初始化新壁纸目录或缺失封面时的默认预览图 |
| 核心常量与几何 | `geometry.js` | `TAU`/`DEG`、`TRAIN_SPEED = 14`、`LAND_LIGHT`、`LabelSheet`、`Geometry` 网格分块构建器 |
| 天空与大气 | `local-sky.js`、`atmosphere.js` | 本地小时选天（`skyAtLocalDate`）、预设太阳向量派生、卷云漂移、月相与软件星图合成 |
| 场景与倒影 | `carriage.js`、`countryside.js`、`tunnel.js`、`reflections.js` | `WINDOW_SEAT`、车厢与秘封静物、3 km 沿线田野/湖/树/农舍/电线、三段隧道 `BORES`、暗窗双人倒影 `COMPANIONS` |
| 渲染管线 | `shaders.js`、`renderer.js`、`software.js` | WebGL 着色器与 `JourneyRenderer`；Canvas 2D Z-buffer 软件渲染 `SoftwareJourney` |
| 交互与宿主 | `ui.js` | 放映控件、行程簿、键鼠/触摸视角、列车声合成、Wallpaper Engine 回调（`fps` / `sky` / `setPaused`）、WebGL→软件自动回退 |
| 仅重烘焙用 | `landlight.js` | **不打进 `dist/index.html`**，仅供 `tools/bake_landlight.cjs` 离线生成 3 张地表树影图 |
| 贴图资产（11 张，全进成片） | `horizon.jpg`、`sky-layers.webp`、`pink_sky-ground.webp`<br>`gold_dawn.jpg`、`gold_dawn-layers.webp`、`gold_dawn-ground.webp`<br>`starry_night.jpg`、`starry_night-layers.webp`、`starry_night-ground.webp`<br>`cabin.webp`、`starfield.webp` | 3 套天空全景（粉天 7168×3584，朝霞/星空 5120×2560）、3 套光学/卷云层、3 套地表树影图、Cycles 车厢烘焙球面图、4096×1024 星图 |

### `tools/`（构建与重烘焙工具）

| 脚本 | 职责 |
|---|---|
| `assemble.py` | **唯一日常构建入口**：把 `src/` 打包为 `dist/index.html`，可选 `--wallpaper-dir <目录>` 同步生成/更新 Wallpaper Engine 项目 |
| `generate_panorama.cpp` | 从数学地形与云体积生成全景 `.ppm` 和光学层 `.pam`（粉天走内置默认参数） |
| `bake_local_skies.py` | 编译 `generate_panorama.cpp` 并按 `src/sky-presets.json` 重烘朝霞与星空的全景和光学层 |
| `bake_starfield.py` | 按 `src/sky-presets.json` 生成 `src/starfield.webp` |
| `bake_landlight.cjs` | 跑 `buildCountryside` + `makeLandLight` 生成 3 张 `*-ground.webp` 地表树影图 |
| `bake_carriage.py` | 用 Node 导出车厢网格和 `WINDOW_SEAT.eye`，再调 Blender Cycles 烘焙 `src/cabin.webp` |

### `dist/` 与 `.gitignore`

- `dist/index.html`（约 8.96 MB，已跟踪）：离线单文件交付入口；浏览器直接打开带放映控件，加 `?wallpaper=1` 进入无边框桌面构图。
- `.gitignore`：忽略 `dist/Hifuu-Train/`、`__pycache__/`、`*.pyc`、`*.tmp`。

---

## 2. 关键场景参数与不变量（改需求必看）

改画面、镜头、景物或光照前，优先核对以下硬约束，避免 WebGL、Canvas 2D 与烘焙图脱节：

- **世界坐标系与行程**：单位米；列车沿 `+X` 匀速行驶，速度 `TRAIN_SPEED = 14 m/s`；一圈 `DURATION = 216 s`（`3024 m`）。右窗朝 `-Z`（大雪山旭岳与湖面），左窗朝 `+Z`（农田、农路与盆地）。首访入场在 `t = 13.6 s`（`190.4 m`），循环接缝由 `213.2–214.7 s` 淡黑、`1.15–2.38 s` 淡入掩盖。
- **默认座位 `WINDOW_SEAT`**（定义在 `src/carriage.js`）：
  - 眼点 `[-0.650, 1.275, -0.660]`，偏航 `+21.5°`，俯仰 `-1.1°`，垂直 FOV `53°`。
  - 列车摇晃只改朝向不改眼点，以对齐 `cabin.webp` 的球面烘焙中心；重烘车厢时 JS `(x, y, z)` 映射为 Blender `(x, -z, y)` = `(-0.650, 0.660, 1.275)`。
- **三段隧道 `BORES`**（定义在 `src/tunnel.js`）：
  - `[-430, 79]`（首段，约 `5.64 s` 出洞）、`[1519, 1581]`（短洞，`108.5–112.93 s`）、`[2898, 3440]`（末段，`207 s` 入洞跨循环缝）。
  - 洞口出洞曝光在 `renderer.js` 和 `software.js` 均读取 `BORES[0][1]` / `BORES[1][1]`。
- **暗窗双人倒影**（定义在 `src/reflections.js`）：
  - 玻璃平面 `PANE_Z = 1.52`，虚像位置 `COMPANION_IMAGE_Z = -2 * PANE_Z - (-0.64)`，只在主窗（`-Z`）且 `smoothstep(0.35, 0.92, uCover)` 非零时按 `strength = 0.49` 混入玻璃反射。
- **地表阴影图映射 `LAND_LIGHT`**（定义在 `src/geometry.js`）：
  - 覆盖世界范围 `x ∈ [-768, 3840]`（宽 `4608`）、`z ∈ [-960, 960]`（高 `1920`），对应 `2048 × 1024` 贴图。
  - WebGL 因 `UNPACK_FLIP_Y_WEBGL = true`，V 轴使用 `(960 - p.z) / 1920`；Canvas 2D 与 `landlight.js` 使用 `(z + 960) / 1920`。两条路径现已统一仅对材质 `10 / 11 / 13` 逐通道乘 RGB 阴影。
- **本地时间天空切换**（`src/sky-presets.json`）：
  - `06:00–10:00` → `gold_dawn`（金色朝霞）
  - `10:00–19:00` → `pink_sky`（粉色天空，唯一启用细月 `moon = true`）
  - `19:00–次日 06:00` → `starry_night`（明亮星空，启用 `starfield.webp`）
  - Wallpaper Engine 宿主属性 `sky` 设为具体预设 ID 时锁定该天空，设为 `auto` 时恢复跟随本地时间；宿主通过 `general.fps` 限帧，`setPaused` 冻结进度。

### 沿线关键景段与地标速查

| 列车时间 | 里程 X (m) | 章节 / 关键看点（右窗 `-Z` / 左窗 `+Z`） |
|---:|---:|---|
| `0.0–5.6 s` | `0–79` | 隧道晨昏：首段隧道及出洞曝光 |
| `13.6 s` | `190` | 首访入场：金色稻原、远湖与旭岳同框 |
| `29.4 s` | `412` | 右窗 `(412, -49)` 稻田湿沟与转向田块 |
| `51.4 s` | `720` | 右窗 `(720, -174)` 长砾洲（湖面基准 `y = -14.0`） |
| `66–84 s` | `924–1176` | 湖岸薄暮核心段：`74 s` 正对开阔湖面与 `(1040, -172)` 小砾洲 |
| `94–96 s` | `1330` | 左窗 `(1330, +52)` 斜沟与农路小桥 |
| `108.5–113.8 s` | `1519–1593` | 短隧道（`110.8 s` 暗窗现莲子/梅莉倒影，`112.9 s` 出洞强光消退倒影） |
| `132 / 140 / 148 s` | `1848–2072` | 白桦林间：近树遮挡 → `140 s` `(1958, -55)` 林窗 → 近树遮挡 |
| `178–189 s` | `2492–2646` | 旭岳初冠雪：右窗 `(2562, -45)` 低田望峰肩；`188.6 s` 左窗 `(2640, +75)` 农舍与草棚 |
| `203–216 s` | `2848–3024` | 右窗露岩路堑收束 → `207 s`（`2898 m`）入分水岭隧道 → 黑场接 `0 s` |

---

## 3. 本机环境与常用命令（Windows 实测）

- **已验证可用运行时**：
  - Python 3.12：`C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe`（也可用 `uv run python`；注意 `python` / `python3` 未加入 PATH，`py` 启动器未注册解释器）。
  - Node.js：`node` v24.14.0 在 PATH 中。
- **离线重烘焙外部依赖现状**：当前本机 PATH 中**未安装/未配置** `g++` / `clang++`、`magick`（ImageMagick）、`blender`；常规前端、着色器、交互、壁纸属性修改**只需重跑 `tools/assemble.py`**，无需重烘焙。
- **重建离线单文件**（改完 `src/` 后执行）：
  ```powershell
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py
  ```
- **重建并同步到 Wallpaper Engine 目录**（保留已有 `project.json` 中的用户自选天空与自定义封面，缺封面时从 `src/preview.jpg` 补齐）：
  ```powershell
  # 本机已安装的 Wallpaper Engine 项目目录：
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py --wallpaper-dir "D:\Program Files (x86)\Steam\steamapps\common\wallpaper_engine\projects\myprojects\Hifuu-Train"
  ```
  制作独立分发包时，将 `--wallpaper-dir` 改为 `dist/Hifuu-Train` 即可（已在 `.gitignore` 中忽略）。

---

## 4. 本次接管清理与修复摘要

1. **删除与瘦身**：迁出 `src/sky-presets.json` 和 `src/preview.jpg` 后，整删 `docs/`（20 文件 / 9.98 MB）、`verification/`（8 文件 / 3.13 MB）、未跟踪的 `dist/Hifuu-Train/`（9.5 MB）及 5 个历史一次性验收/勘测/跑分脚本；清理了 `src/` 各模块死代码、未用 CSS 变量/色表项/着色器变量及冗余分支。
2. **配置与常量收敛**：天空预设与照明参数合并进 `src/sky-presets.json`；`TRAIN_SPEED`、`LAND_LIGHT`、`BORES` 跨模块共享。
3. **修复的 6 个真实 Bug**：
   - `src/ui.js`：进度条拖动补齐 `pointercancel` / `blur` 收尾，修复取消拖动后时间轴卡死。
   - `src/ui.js`：将 WebGL 构造与首次 `draw()` 统一纳入回退异常捕获，抽 `useSoftware()` 复用。
   - `src/software.js`：自动降分辨率改为按实际绘制耗时（`> 85 ms`）而非两帧间隔判断，修复 Wallpaper Engine 低 FPS 限帧下误降画质。
   - `src/software.js`：地表阴影改为仅对材质 `10/11/13` 乘 RGB 三通道，对齐 WebGL。
   - `tools/bake_*.py`：补齐 `encoding='utf-8'` 与新预设路径，避免 Windows GBK 解码报错。
   - `tools/assemble.py`：先校验参数再写文件、去掉写死的 `Hifuu-Train` 目录名限制、更新 `project.json` 时保留用户已选的有效天空值。
4. **实测复核**：全部 JS 语法通过 `node --check`；`assemble.py` 正常构建与 `--wallpaper-dir` 自定义目录/保留天空选择测试通过；真实浏览器打开 `dist/index.html` 实测 WebGL 渲染、星空夜景、行程簿跳转与拖拽正常，零控制台/网络错误；几何规模核对完全一致（车厢 74,091 三角形、外景 102,703 三角形、植被卡 10,004 张）。

---

## 5. 已知注意点与待办边界

- **粉天重烘焙耦合**：`tools/bake_local_skies.py` 默认跳过 `pink_sky`（粉天由 `generate_panorama.cpp` 内置默认参数生成）；`src/atmosphere.js` 的月相计算亦内置了粉天太阳角（`-42.8° / 7.7°`）。若未来修改粉天太阳角，需同步改这两处。
- **C++ 非 ASCII 路径注意**：`tools/generate_panorama.cpp` 使用窄字符 `fopen`，在 Windows 上重烘远景时输出临时文件应放在纯 ASCII 路径。
- **未实测项**：手机真机双指缩放未实测；本次浏览器实测覆盖了 WebGL 路径，Canvas 2D 软件路径通过了语法、逻辑复核与场景构图验证，尚未在禁用 WebGL 的无头 Chromium 下截屏复看。
- **待用户决策（未擅自执行）**：
  1. 本机 Steam Wallpaper Engine 目录（`...\myprojects\Hifuu-Train`）尚未用本次清理后的源码刷新，确认后跑一条 `--wallpaper-dir` 即可同步。
  2. Git 远端存在 4 个历史分支（`feature/scenery-and-local-skies`、`planning/exterior-landscape-survey`、`wallpaper/window-seat-reflections` 均已合入 `main`；`experiment/dream-sky` 为未合入的旧天空实验分支），以及 `.git` 历史包体约 56 MB，是否删远端旧分支或保持原状由用户决定。
  3. 当前工作区清理改动尚未 `git commit`，待用户确认或结合后续改动一并提交。
- **本会话协作约定**：涉及代码编写/排查时多调 GPT 子代理，当前项目优先使用官方 `gpt-6.2-astra`；如遇官方额度保护/耗尽，**不要自动回退**，直接暂停通知用户切换账号。
