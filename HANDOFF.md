# 秘封的列车旅行 · Antigravity 状态交接文档

> 面向 **Antigravity** 接管与后续迭代的单一事实源。项目为无网络依赖的单文件离线 HTML 动态壁纸与交互式 3D 观景铁路（北海道秋日 · 大雪山旭岳），当前已完成 **阶段 0：WebGL2 模块化地基重构**，支持普通桌面浏览器与 **Wallpaper Engine** 网页壁纸宿主；不支持 WebGL2 时退回内嵌静态 `preview.jpg`。

---

## 1. 当前架构与文件归属（阶段 1 四路并发零冲突设计）

源码按模块拆目录存放，[assemble.py](tools/assemble.py) 自动按固定顺序扫描各业务目录下的全部 `*.js` 拼入单文件 [dist/index.html](dist/index.html)（当前约 **8.72 MB**，零 npm/Vite 依赖）。

### 共享核心（仅统筹者 Antigravity 可修改）

| 文件 | 职责 |
|---|---|
| `src/config/world.js` | 全局常数：`TRAIN_SPEED = 14`、`DURATION = 216`、`LOOP_LENGTH = 3024`、`LAND_LIGHT`、`PANE_Z = 1.52`、`WINDOW_RECT`、三机位表 `CAMERA_VIEWS`（`window` / `left` / `right`） |
| `src/core/math.js` | 数学工具、`paint`、`cameraFrame`、`noiseSheet` |
| `src/core/geometry.js` | `LabelSheet`、`Geometry` 网格与树卡构建器（同时兼容 `tools/bake_landlight.cjs`） |
| `src/core/webgl.js` | WebGL2 工具（`#version 300 es`）、`compileProgram`、`useProgram`（支持 `sampler2D`/`float`/`vec2`/`vec3`/`vec4`/`int`）、`createTexture2D`、`createMeshBuffers`、`drawMeshes`、`RenderTargets`（4x MSAA + `DEPTH_COMPONENT24` + `RGBA16F`/自动降级 `RGBA8` + `blitFramebuffer` 解析） |
| `src/core/frame.js` | 模块注册表 `registerModule({ id, order, init, update, draw })` 与共享服务槽 `WORLD_API`（`heightAt`、`treeMask`、`boreCover`、`bores`、`collectTrees`） |
| `src/core/engine.js` | 固定 6-Pass 管线：`exterior`（4x MSAA, `near = 1.5 m`）→ `resolve` → `exterior_post` → `cabin`（独立 24-bit 深度, `near = 0.06 m`）→ `glass` → `final_post`；支持 `?only=<id>` 单模块隔离调试 |
| `src/core/ui.js` | 放映界面、行程簿、三机位平滑切换（1.2 s + `1/2/3` 快捷键）、壁纸模式鼠标微调（±6° 偏航 / ±3° 俯仰 / ±3 cm 平移视差，10% 死区，τ=0.3s 跟随，静止 3s 后 τ=1.3s 无回弹回正）、超宽屏 HFOV 上限 92°、Wallpaper Engine 属性回调（`fps` / `sky` / `view` / `parallax` / `setPaused`）、静态保底图回退 |
| `src/page.html` | 页面模板与样式；含 `@@PRESETS@@`、`@@FALLBACK_IMG@@`、`@@SKY_IMAGES@@`、`/*@@SOURCES@@*/` 占位符 |
| `src/sky-presets.json` | 3 套天空预设的单一数据源（06–10 `gold_dawn`、10–19 `pink_sky`、19–次日06 `starry_night`） |
| `src/preview.jpg` | 壁纸默认封面与 WebGL2 不可用时的内嵌静态保底图 |

### 4 个并发业务模块（阶段 1 每路子代理只改各自目录）

| 阶段 1 模块 | 独占目录 | 现有文件 | 职责与数据契约 |
|---|---|---|---|
| **M1 车厢** | `src/cabin/` | `carriage.js`、`cabin.js` | 车厢与秘封道具几何、实时 WebGL2 着色（已彻底移除 `cabin.webp`）；读 `frame.light` 与 `frame.tex.komorebi` |
| **M2 植被** | `src/vegetation/` | `atlas.js`、`vegetation.js` | 树叶图集、窗外植被渲染（已开启 4x MSAA + `SAMPLE_ALPHA_TO_COVERAGE` + `fwidth` 锐化）；读 `WORLD_API`，写 `frame.tex.komorebi`（当前为 1×1 白图占位） |
| **M3 地景** | `src/terrain/` | `tunnels.js`、`countryside.js`、`terrain.js` | 三段隧道 `BORES`、地形/田野/湖面/农舍/稻架（已删电线杆与悬垂电线）；向 `WORLD_API` 注册 `heightAt`、`treeMask`、`boreCover`、`collectTrees` |
| **M4 大气/玻璃/后处理** | `src/atmos/`、`src/glass/`、`src/post/` | `calendar.js`、`panorama.js`、`sky.js`；`companions.js`、`glass.js`；`post.js` | 天空穹顶并填充 `frame.light` 与天空/地表贴图；物理玻璃反射与隧道/夜间双人倒影（已删对侧固定立柱竖痕）；`exterior_post` 与 ACES `final_post` |

### 保留的贴图与离线工具

- **运行时贴图（10 张，全进成片）**：3 张全景（`horizon.jpg`、`gold_dawn.jpg`、`starry_night.jpg`）、3 张卷云光学层（`sky-layers.webp`、`gold_dawn-layers.webp`、`starry_night-layers.webp`）、3 张地表阴影（`pink_sky-ground.webp`、`gold_dawn-ground.webp`、`starry_night-ground.webp`）、1 张星图（`starfield.webp`）。（`cabin.webp`、`software.js`、`bake_carriage.py` 已永久删除。）
- **离线烘焙工具（`tools/`）**：`assemble.py`（日常唯一构建脚本）、`generate_panorama.cpp`、`bake_local_skies.py`、`bake_starfield.py`、`bake_landlight.cjs`（配 `src/landlight.js`）。

---

## 2. 本机环境与常用命令（Windows 实测）

- **运行时**：Python 3.12 为 `C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe`（或 `uv run python`；`python`/`python3` 未进 PATH）；Node v24.14.0 在 PATH。
- **重建离线单文件**：
  ```powershell
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py
  ```
- **重建并同步 Wallpaper Engine 已安装项目**（保留用户已选的 `sky` / `view` / `parallax`）：
  ```powershell
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py --wallpaper-dir "D:\Program Files (x86)\Steam\steamapps\common\wallpaper_engine\projects\myprojects\Hifuu-Train"
  ```
- **URL 调试参数**：`?wallpaper=1`（模拟无边框壁纸模式与鼠标微调）、`?only=cabin|terrain|vegetation|atmos`（单模块隔离调试）。

---

## 3. 已完成进度与实测验证

- **阶段 0 已完成并本地提交**：
  - 彻底迁移至 WebGL2（4x MSAA + `DEPTH_COMPONENT24` + HDR `RGBA16F` 及 `RGBA8` 自动回退 + 窗外近裁剪面推至 `1.5 m`、车厢独立近裁剪面 `0.06 m`）。
  - 永久删除 Canvas 2D（`software.js`）、单点烘焙（`cabin.webp` / `bake_carriage.py`）、窗外电线杆与悬垂电线、玻璃固定对侧立柱竖痕。
  - 上线三视角（默认 `window` 正对主窗 + `left` 左侧座 + `right` 右侧座）、壁纸鼠标微调自动回正，以及 Wallpaper Engine 三项属性（`sky`、`view`、`parallax`）。
  - **已实测**：22 个 JS 脚本通过 `node --check`；无头 Chrome 实测 4x MSAA HDR/LDR 路径、三视角、隧道、夜景、鼠标微调与 `?only=` 零 WebGL 错误；Antigravity 浏览器实拍复核正对主窗/左座/右座与 `?wallpaper=1` 画面干净、无电线、无固定竖痕；已同步更新本机 Wallpaper Engine 目录。

---

## 4. 下一步：阶段 1（4 路并发攻坚）与阶段 2（整合调优）

### 阶段 1 待办（基于当前阶段 0 提交开 4 个独立 `git worktree` 并发执行）

1. **M1 车厢（`src/cabin/`）**：
   - 修复全车穿模：所有座椅靠背插穿窗台板（12.4 cm）、主桌穿窗台且压左座垫（21 cm）、普通小桌插侧壁、帽子与行李箱提手/围巾间距微调。
   - 升级实时车厢着色：启动时一次性计算顶点 AO + 桌下/椅下/行李架软阴影贴片 + 窗户面积光衰减与室内外曝光差 + 定向冷暖半球环境光 + 材质区分（清漆木纹/天鹅绒座椅/黄铜高光）+ 接收 `frame.tex.komorebi` 动态林荫光斑 + 夜间暖顶灯。
   - 优化正对主窗底栏（15–20%）前景道具摆位（莲子帽、梅莉围巾、手帖、车票、咖啡/保温瓶），压低对比度、靠光斑扫过提亮。
2. **M2 植被（`src/vegetation/`）**：
   - 废除 60–120 m 旋转巨型林墙纸片，按距离改三层稳定植被：近层 `0–40 m`（实例化十字面片/树冠团 + 微风摆动）、中层 `40–400 m`（8–15 m 固定朝向轨道不旋转的错位树卡 + 实例秋色随机）、远层 `>400 m`（连续噪声上沿林带剪影 + 雾）。
   - 64 m 分块剔除 + 边缘抖动淡入淡出 + 保覆盖率 mipmap；按沿线树位生成并写入滚动林荫光斑遮罩 `frame.tex.komorebi` 供 M1 使用。
3. **M3 地景（`src/terrain/`）**：
   - 升级程序化地表着色（精细田垄条纹、地块色差、收割茬地、田埂防风林、距离水线湿岸带与浅水渐变、菲涅尔天空反射与细腻波纹水面）。
   - 增添北海道标志性程序化小物件（白色牧草卷、红蓝铁皮复折屋顶谷仓、筒仓、落叶松林带），完善 `heightAt(x, z)` 与 `treeMask(x, z)`。
4. **M4 大气 · 玻璃 · 后处理（`src/atmos/`、`src/glass/`、`src/post/`）**：
   - 在 `exterior_post` 实现距离 + 高度空气透视雾（雾色取自天空地平线，拉出远山/湖/田层次）。
   - 调优物理玻璃反射（白天几乎不可见，夜间克制微显不糊星湖，隧道内柔和浮现莲子/梅莉倒影；逆光 1:1 微尘）。
   - 在 `final_post` 补齐三套天空的电影感参数化调色（ACES/AgX + 轻度泛光 + 轻微胶片颗粒与暗角）。

### 阶段 2 整合收尾
- 合并 4 路 worktree，统一调三套天空光感、正对窗构图与桌面左 15%/底栏任务栏留白、压缩内嵌静态保底图控制最终体积（目标 ≤ 9–11 MB），并加 30 FPS 省电档选项。

---

## 5. 协作约定与遗留提醒
- **子代理模型**：本项目继续优先调用官方 **`gpt-6.2-astra`**（默认 `high` 强度，未获指令不开 fast）；若撞官方额度保护/耗尽，**直接暂停通知用户换号或用重置卡，绝不自动回退中转通道**。
- **Git 远端状态**：本地已提交两笔干净提交（未推送 `origin`）；远端仍有 4 个历史分支（3 个已合入 `main`，1 个 `experiment/dream-sky`），等用户指令再决定是否清理或推送。
