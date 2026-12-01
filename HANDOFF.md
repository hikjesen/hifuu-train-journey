# 秘封的列车旅行 · Antigravity 状态交接与模块施工手册

> **单一事实源**（同时面向 Antigravity 统筹者与独立分支开发的本地/云端 GPT 子代理）。
> 项目为无网络依赖的单文件离线 HTML 动态壁纸与交互式 3D 观景铁路（北海道秋日 · 大雪山旭岳），采用纯原生 JS + **WebGL2**（4× MSAA + 24 位深度 + HDR），服务于桌面浏览器与 **Wallpaper Engine** 网页壁纸宿主；不支持 WebGL2 时退回内嵌静态 `preview.jpg`。

---

## 1. 当前状态与架构总览

- **已完成**：历史清理（已移除旧 `docs/`、`verification/`、`software.js`、`cabin.webp`、`bake_carriage.py`、电线杆与悬垂电线、玻璃固定立柱反射）+ **阶段 0：WebGL2 模块化地基重构**。
- **构建方式**：零 npm / 零 Vite / 零 `node_modules`。`tools/assemble.py` 自动按顺序拼接 `src/` 下各目录源码并内联贴图，生成 `dist/index.html`（当前约 8.72 MB）。
- **核心渲染管线（`src/core/engine.js` 固定 6 Pass）**：
  1. `exterior`：绑定窗外 4× MSAA FBO（`RGBA16F` 或自动降级 `RGBA8` + `DEPTH_COMPONENT24`，近裁剪面 `near = 1.5 m`，远裁剪面 `far = 2600 m`），按序绘制 `terrain` → `vegetation` → `atmos`（天空穹顶在最后，深度 `1.0` + `LEQUAL`）。
  2. `resolve`：`blitFramebuffer` 将 4× MSAA 窗外颜色与 24 位深度解析到单采样贴图 `frame.tex.exteriorColor`、`frame.tex.exteriorDepth`。
  3. `exterior_post`：绑定单采样 `sceneColor` FBO（关深度测试），执行窗外后处理（空气透视雾等）。
  4. `cabin`：保留 `sceneColor` 颜色，清空其 24 位深度缓冲，开深度测试，用独立近裁剪面 `near = 0.06 m` 绘制实时车厢。
  5. `glass`：在 `sceneColor` 上混合主窗玻璃与隧道/夜间双人倒影。
  6. `final_post`：绑定屏幕缓冲 `null`，做曝光、电影感调色、ACES 色调映射、轻泛光/颗粒/暗角与 sRGB 编码输出。
- **线性色彩空间约定（重要）**：`exterior`、`cabin`、`glass` 全部输出**线性 HDR 颜色**（sRGB 顶点色或贴图采样前须经 `toLinear(...)`），`exterior_post` 直接在线性空间运算，`final_post` 在最后统一做 `aces(...)` 与 `pow(..., 1.0 / 2.2)`。

---

## 2. 目录与共享契约（分支并发防冲突红线）

### 全局只读核心（模块分支**严禁修改**）

| 文件 | 提供的全局符号 / 契约 |
|---|---|
| `src/config/world.js` | `TRAIN_SPEED = 14`、`DURATION = 216`、`LOOP_LENGTH = 3024`、`LAND_LIGHT = { x0:-768, z0:-960, w:4608, h:1920 }`、`PANE_Z = 1.52`、`WINDOW_RECT = { xMin:-1.105, xMax:1.105, yMin:0.899, yMax:2.101, z:-1.52 }`、`CAMERA_VIEWS`（`window` / `left` / `right`） |
| `src/core/math.js` | `TAU`、`DEG`、`clamp`、`smooth`、`lerp`、`sub3`、`cross3`、`norm3`、`paint`、`cameraFrame`、`noiseSheet` |
| `src/core/geometry.js` | `LabelSheet`、`Geometry`（`tri`, `vtri`, `quad`, `box`, `cyl`, `sphere`, `label`, `tree`） |
| `src/core/webgl.js` | `PERSPECTIVE`、`MESH_VS`、`LINEAR_COLOR`、`SCREEN_VS`、`compileProgram`、`useProgram`（支持 `sampler2D`/`float`/`vec2`/`vec3`/`vec4`/`int`）、`cameraUniforms(frame, near)`、`createTexture2D`、`createMeshBuffers`、`drawMeshes`、`RenderTargets` |
| `src/core/frame.js` | `registerModule({ id, order, init(gl, ctx), update(frame), draw(passId, frame) })`、`WORLD_API = { heightAt, treeMask, boreCover, bores, collectTrees }` |
| `src/core/engine.js` | 每帧构建 `frame = { t, dt, now, travel, cover, playing, viewId, width, height, aspect, vfov, lens, camera:{ eye, f, r, u }, sky, light:{ sunDir, sunColor, skyUp, skyDown, fogColor, fogDensity, exposure, isNight, cabinLight, adapt, portalExposed }, tex:{ exteriorColor, exteriorDepth, sceneColor, komorebi, skyPanorama, skyLayers, stars, landLight, grain }, only }` |
| `src/core/ui.js` | 三视角平滑切换（1.2s + `1/2/3`）、壁纸鼠标微调自动回正、行程簿、列车声、Wallpaper Engine 属性（`fps`、`sky`、`view`、`parallax`、`setPaused`） |

### 跨模块固定接口约定

1. **`tools/assemble.py` 自动收录**：`assemble.py` 自动按目录顺序拼接 `atmos/` → `terrain/` → `vegetation/` → `cabin/` → `glass/` → `post/` 下的全部 `*.js`（目录内按文件名排序）。模块内可按需拆分子文件，无需修改 `assemble.py` 或 `engine.js`。
2. **`WORLD_API`（M3 写入，M2 与引擎读取）**：
   - `WORLD_API.heightAt(x, z)`：返回世界 `(x, z)` 处精确地表高程（米）。
   - `WORLD_API.treeMask(x, z)`：返回 `[0, 1]` 树冠/林地权重（M3 也可提供可种树避让规则，避免树种到湖里、铁道上、农舍/谷仓/牧草卷上）。
   - `WORLD_API.boreCover(travel)`、`WORLD_API.bores`、`WORLD_API.collectTrees()`。
3. **`frame.tex.komorebi`（M2 写入，M1 读取）**：
   - M2 在 `init()` 离线一次性烘焙一张 `gl.REPEAT`（S 轴）/ `gl.CLAMP_TO_EDGE`（T 轴）的滚动林荫透光遮罩（例如 `2048 × 64` RGBA8，R 通道 `1.0` = 全日光、`0.0` = 浓树影，零每帧上传开销），在 `update(frame)` 中挂到 `frame.tex.komorebi`。
   - **统一采样公式**：M1 在车厢片元着色器中按 `u = fract((uTravel + p.x) / 3024.0)`、`v = clamp((p.z + 1.52) / 3.04, 0.0, 1.0)` 采样 `texture(uKomorebi, vec2(u, v)).r`。未合入 M2 时，默认 1×1 白图返回 `1.0`，两模块完全解耦。
4. **`frame.tex.exteriorDepth` 线性深度重建（供 M4 `exterior_post` 使用）**：
   - 窗外 Pass 固定 `near = 1.5`、`far = 2600.0`，深度贴图采样 `d = texture(uExteriorDepth, vUv).r`（天空像素 `d >= 0.99999`）。
   - 相机前向线性深度：`float z = (2.0 * 1.5 * 2600.0) / (2600.0 + 1.5 - (2.0 * d - 1.0) * (2600.0 - 1.5));`
   - 射线方向与世界相对高度：`vec2 s = (vUv * 2.0 - 1.0) * uLens; vec3 ray = normalize(uForward + s.x * uRight + s.y * uUp); float dist = z / max(dot(ray, uForward), 1e-4); float worldY = uEye.y + ray.y * dist;`
5. **GL 状态恢复纪律**：任何模块在 `draw()` 中开启 `BLEND`、`SAMPLE_ALPHA_TO_COVERAGE`、改 `depthMask` 或 `cullFace`，必须在离开 `draw()` 前恢复默认状态。

---

## 3. 分支开发与提交纪律（本地/云端 GPT 必读）

> 适用于在云端或本地基于 `main` 单开分支执行 M1 / M2 / M3 / M4 的任何代码代理：

1. **严守目录边界**：每个模块分支**只能新增或修改自己独占目录下的 `src/<module>/*.js`**，严禁修改 `src/config/`、`src/core/`、`src/page.html`、`tools/assemble.py` 或其他模块目录；若确实需要扩展共享契约，先在回复中说明理由，由 Antigravity 统筹修改。
2. **禁止提交 `dist/index.html`**：本地验证时可以跑 `assemble.py` 测试打包和预览，但**提交分支前必须还原 `dist/index.html`**（`git checkout -- dist/index.html`），防止多模块分支合并时在 8.7 MB 单文件上发生冲突。合并到 `main` 后再统一重建 `dist/index.html`。
3. **禁止过度工程化**：不引入 npm / Vite / 第三方库；不写 SHA-256 校验脚本；不往仓库里落盘 `docs/`、`verification/`、截图或验收报告。
4. **最小必要验证**：对改动文件跑 `node --check`，并运行 `assemble.py` 确认打包无报错；有条件时用 `?only=<moduleId>` 或浏览器检查 WebGL 错误码为 `0` 且画面正常。

---

## 4. 阶段 1 模块施工说明书（可直接拆给独立分支执行）

### M1 · 车厢精修与实时着色（独占目录：`src/cabin/`）
- **现有文件**：`src/cabin/carriage.js`、`src/cabin/cabin.js`
- **必做清单**：
  1. **彻底修复全车穿模**：
     - 全车座椅靠背外沿（原 `|z| = 1.469 m`）插穿窗台板（`|z| = 1.345–1.532 m, y = 0.884 m`）达 `12.4 cm` → 收缩靠背靠窗端或抬高/错开窗台净空，保证靠背与窗台、窗帘零互穿。
     - 主座大桌（`bay = 0, s = -1`）原 `y ∈ [0.881, 0.917]`、`z` 至 `-1.488 m` 与窗台板重叠互穿且左缘压过左座垫 `21 cm` → 调整桌面高度、深度与 X 范围，使桌板紧贴窗台而不互穿，且两侧座位膝部空间自然。
     - 其余卡座普通小桌原 `|z|` 至 `1.479 m` 插进侧壁 → 缩回侧壁内面以里，支架干净落地/贴壁。
     - 修正莲子帽与下方紫围巾/皮箱提手的间距，消除帽檐下方的悬空黑缝。
  2. **正对主窗前景叙事构图**：
     - 在默认机位 `CAMERA_VIEWS.window`（`eye: [-0.08, 1.29, -0.58], yaw: 0, pitch: -0.02, fov: 50`）下，桌面占画面底栏约 15–20%，合理摆位莲子黑帽（白缎带）、紫围巾、摊开的《天体観測手帖》与铅笔、两张车票、可添一只低调的保温杯/咖啡罐；保持道具低对比度，不抢窗外风头，且画面左侧 15%（桌面图标区）保持低视觉干扰。
  3. **高品质 WebGL2 实时车厢着色（不塑料）**：
     - **启动时一次性顶点 AO**：用轻量几何遮蔽/邻近盒体采样为车厢顶点计算静态 AO（通过扩展顶点属性或打包进顶点色/单独属性），并在桌底、椅底、行李架下方贴柔和接触阴影贴片。
     - **窗户面积光衰减 + 定向冷暖半球环境光**：靠窗侧受 `frame.light.skyUp`（冷天光）照明并随距 `-Z` 窗面距离自然衰减，靠过道/内壁侧受暖木反弹光，保留“室内偏暗、窗外微亮”的电影曝光层次。
     - **材质区分**：清漆木纹（粗糙度起伏 + 菲涅尔高光）、天鹅绒绿座椅（柔和边缘泛光 / sheen，无塑料高光）、黄铜/金属扶手与箱扣（窄锐高光）、亚麻窗帘/纸页漫反射。
     - **动态林荫光斑与夜间暖灯**：按第 2 节统一公式采样 `frame.tex.komorebi`（用 `uTravel = frame.travel`），让窗外树影光斑柔和扫过桌面、帽子、手帖与座椅；夜间（`frame.light.isNight`）或进隧道（`frame.cover`）时切为暖色车厢顶灯照明。

---

### M2 · 稳定三层植被与林荫光斑（独占目录：`src/vegetation/`）
- **现有文件**：`src/vegetation/atlas.js`、`src/vegetation/vegetation.js`
- **必做清单**：
  1. **根治树木抽动与穿插**：
     - 彻底废除 `60–120 m` 宽的旋转大林墙纸片（原 `species 3 / 5` 宽卡随相机旋转导致深度扫切与跳变）。
     - **不绕相机旋转**：因视角集中在 `±Z` 附近，树卡片统一**固定朝向轨道（法线沿 `±Z`）**或用固定角度交叉面片，从根上消除旋转扫切穿插。
  2. **按距轨道距离分三层表达（用 WebGL2 实例化渲染 `drawArraysInstanced`）**：
     - **近层 `0–40 m`**：实例化交叉十字双面片（或三面立体树冠）+ 芒草丛，带轻柔微风顶点摆动，精细白桦/落叶松/秋叶层次。
     - **中层 `40–400 m`**：`8–15 m` 宽的固定朝向错位树卡，按实例随机秋色色偏（金黄、焦橙、深针叶绿）与尺度变化。
     - **远层 `> 400 m`**：连续程序化林带剪影网格（顶缘带多层噪声树冠起伏），融入远景雾色，不再堆单棵离散树卡。
  3. **抗闪烁与防 pop-in**：
     - 保持 `gl.SAMPLE_ALPHA_TO_COVERAGE` + `fwidth` 透明度锐化；生成 `atlas` mipmap 时做**保 alpha 覆盖率**缩放（防止远处树叶变稀/发黑）。
     - 沿 X 轴每 `64 m` 分块做视锥剔除（余量 ≥ 最大树半宽 + 淡入距离），在可见距离边界用屏幕空间抖动（dithered fade）平滑进出，杜绝边缘闪现。
  4. **输出动态光斑贴图 `frame.tex.komorebi`**：
     - 在 `init()` 中根据 `WORLD_API.collectTrees()`（右侧 `-Z` 沿线近中景树位置与宽度，结合碎叶抖动噪声）一次性生成 `2048 × 64` 滚动光斑遮罩纹理（`REPEAT` S / `CLAMP_TO_EDGE` T），在 `update(frame)` 中挂入 `frame.tex.komorebi`，供 M1 实时投影进车厢。

---

### M3 · 精细北海道地景与水面（独占目录：`src/terrain/`）
- **现有文件**：`src/terrain/tunnels.js`、`src/terrain/countryside.js`、`src/terrain/terrain.js`
- **核心原则**：**靠地表着色器和有辨识度的北海道地标小物件去掉 N64 粗模感，严禁无脑堆地形网格面数**；继续保持无电线杆/无悬垂电线；保持 `WORLD_API` 全部导出（`heightAt`、`treeMask`、`boreCover`、`bores`、`collectTrees`）和 `tools/bake_landlight.cjs` 兼容。
- **必做清单**：
  1. **程序化精细地表着色（`terrain.js`）**：
     - 农田着色器加入多层次垄沟条纹、相邻地块色差与湿度变化、已收割茬地粗糙质感、田埂草边与低矮防风林影带；利用 `fwidth` 做好远距抗锯齿，杜绝摩尔纹。
     - 岸线基于到水线高差（`p.y - waterY`）生成自然**湿润暗岸带、碎砾过渡与浅水底色透视渐变**，去掉生硬几何接缝。
     - 湖面升级多频细波纹法线、准确菲涅尔公式反射天空全景（`sphereColor`）、随三套天空自动协调的日/霞/星野水色与日照碎光带。
     - 近铁道路基补强碎石道砟颗粒与枕木/护坡层次，消除平涂灰带感。
  2. **北海道（美瑛/富良野风）标志性程序化小物件（`countryside.js`）**：
     - **白色牧草卷**（成组散落在已割草坡/田块上，带微倾斜与贴地高度）。
     - **复折屋顶（Gambrel roof）红/蓝铁皮谷仓 + 圆柱筒仓**，取代简陋方块农舍；增加屋檐厚度、木框窗与夜间微弱暖窗光（随 `frame.light.isNight` 柔和点亮！）。
     - 保留并精修沿线经典看点：左窗 `95 s`（`x=1330`）斜沟小农桥、右窗 `51 s` / `74 s` 长短砾洲与开阔倒影湖面、`140 s` 白桦林窗、`183 s` 旭岳前景低田、`203 s` 入洞前露岩路堑。
  3. **完善 `WORLD_API.treeMask(x, z)` / 树位避让**：确保树木不与新增谷仓、筒仓、牧草卷、铁道及湖面穿插。

---

### M4 · 大气透视雾、物理玻璃与电影后处理（独占目录：`src/atmos/`、`src/glass/`、`src/post/`）
- **现有文件**：`src/atmos/{calendar,panorama,sky}.js`、`src/glass/{companions,glass}.js`、`src/post/post.js`
- **必做清单**：
  1. **统一三套天空光照表（`atmos/sky.js`）**：
     - 完善 `frame.light` 中的太阳方向、太阳色、天光上下半球色（`skyUp` / `skyDown`）、雾色（与天空全景地平线色相一致）与雾密度，确保朝霞（金暖+长春花蓝）、粉天（玫瑰杏金+紫蓝）、星空（冷靛银蓝）三套情绪分明且全场景受光统一。
  2. **距离 + 高度空气透视雾（`post/post.js` 的 `exterior_post`）**：
     - 利用 `frame.tex.exteriorDepth` 按第 2 节公式重建真实距离 `dist` 与高度 `worldY`，在 `exterior_post` 中在线性空间叠加**指数距离雾 + 贴地薄岚（高度衰减）**，雾色结合地平线色与太阳方向前向散射（Mie 辉光），天空像素（`d >= 0.99999`）不重复加雾；彻底拉开远山、湖岸、中景林带与近田的空气层次。
     - 第一版保持关闭运动模糊（预留好 `exteriorDepth` 入口即可，避免鬼影）。
  3. **物理玻璃反射与克制的双人倒影（`glass/glass.js`）**：
     - 反射强度由“车内亮度与车外亮度比值 + 菲涅尔”物理驱动：白天开阔景段几乎完全通透；**夜间开阔星湖段只保留非常克制的微弱玻璃质感与极淡侧影（不再把星湖糊脏）**；进入短隧道与长隧道暗区（`frame.cover` 升高）时，莲子与梅莉的暖色双人倒影再柔和清晰地浮现。
     - 玻璃微尘保持 1:1 比例不拉伸，仅在逆光朝向太阳时极轻微显现。
  4. **电影感后处理（`post/post.js` 的 `final_post`）**：
     - ACES / AgX 色调映射 + 按当前天空预设（`gold_dawn` / `pink_sky` / `starry_night`）做克制的参数化调色（暗部/中间调/高光微调，避免发灰或过饱和）。
     - 轻量单/双 pass 柔光泛光（仅提取高亮云缘/日照湖面碎光/车厢暖灯，不糊画面）+ 极细微动态胶片颗粒 + 柔和暗角。

---

## 5. 本机环境与常用命令

- **本机 Windows 已实测环境**：
  - Python 3.12：`C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe`（或 `uv run python`；`python`/`python3` 不在 PATH）
  - Node.js：`node` v24.14.0 在 PATH
- **日常构建命令**：
  ```powershell
  # 重建 dist/index.html
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py

  # 同步到本机 Wallpaper Engine（自动保留用户已选的 sky / view / parallax）
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py --wallpaper-dir "D:\Program Files (x86)\Steam\steamapps\common\wallpaper_engine\projects\myprojects\Hifuu-Train"
  ```
- **URL 调试参数**：`?wallpaper=1`、`?only=cabin`、`?only=vegetation`、`?only=terrain`、`?only=atmos`。
- **离线重烘焙备注**：`tools/generate_panorama.cpp`、`bake_local_skies.py`、`bake_starfield.py`、`bake_landlight.cjs` 保留供重烘远景/星图/地表阴影；当前本机 PATH 未装 `g++`/`magick`，日常开发无需重烘焙。

---

## 6. 协作约定（Antigravity 本地调度用）
- **子代理模型**：本地优先调用官方 **`gpt-6.2-astra`**（`high` 强度，不开 fast）；撞官方额度时**立即暂停通知用户换号或用重置卡，不自动回退中转通道**。
- **推进策略**：因 5 小时额度紧张，阶段 1 改为**本地逐个模块推进**（或部分模块由用户在云端拉分支按第 4 节施工手册独立执行），每次给子代理的指令严格限定在单模块目录内、精简上下文，最后由 Antigravity 统筹合并、实测调优并做阶段 2 收尾（含压缩内嵌静态保底图至 ≤150 KB、加 30 FPS 省电档）。
