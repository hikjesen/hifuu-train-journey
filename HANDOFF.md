# 秘封的列车旅行 · Antigravity 状态交接与模块施工手册

> **单一事实源**（同时面向 Antigravity 统筹者与独立分支开发的本地/云端 GPT 子代理）。
> 项目为无网络依赖的单文件离线 HTML 动态壁纸与交互式 3D 观景铁路（北海道秋日 · 大雪山旭岳），采用纯原生 JS + **WebGL2**（4× MSAA + 24 位深度 + HDR），服务于桌面浏览器与 **Wallpaper Engine** 网页壁纸宿主；不支持 WebGL2 时退回内嵌静态 `preview.jpg`。

---

## 1. 当前状态与架构总览

- **已完成**：历史清理 + **阶段 0（WebGL2 模块化地基）** + **阶段 1 全部四模块（M1 车厢 / M2 植被 / M3 地景 / M4 大气玻璃后处理）** + **阶段 2 整合收尾（保底预览图瘦身、全链路实机验证、Wallpaper Engine 同步）**。
- **构建方式**：零 npm / 零 Vite / 零 `node_modules`。`tools/assemble.py` 自动按顺序拼接 `src/` 下各目录源码并内联贴图，生成 `dist/index.html`（当前约 **8.17 MB**）。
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

### M1 · 车厢精修与实时着色（独占目录：`src/cabin/`）— ✅ 已完成并验收
- **现有文件**：`src/cabin/carriage.js`、`src/cabin/cabin.js`
- **已落盘成果**：
  1. 全车穿模已彻底修复：窗台收至 `|z| ∈ [1.388, 1.532]`、座椅靠窗端收至 `|z| ≤ 1.365`、窗帘同步避让；主桌整理为 `x ∈ [-0.47, 0.47]`、`z ∈ [-1.374, -0.974]`、`y = 0.923`，不再穿窗台或压左座垫；普通小桌缩回侧壁内面以里；皮箱提手改至前脸，莲子帽严丝合缝贴在紫围巾上，零悬空缝。
  2. 正对主窗前景构图已优化：桌面底栏占 ~15–18%，画面最左 15% 留空给桌面图标；手帖居中、车票在左、皮箱+紫围巾+莲子帽+咖啡保温罐在右，且左右座视角均可自然看到桌面与窗框纵深。
  3. 实时 WebGL2 车厢着色：10 cm 体素顶点 AO 场（启动一次烘焙 + 三线性插值）+ 独立乘法接触阴影贴片 Pass（`MAT.shadow = 21`）+ 窗户圆角开口 SDF 日光投影与 `frame.tex.komorebi` 统一 UV 采样 + 窗光距离衰减 + 定向冷暖半球环境光 + 清漆木纹/金属黄铜/天鹅绒泛光/纸页哑光材质区分 + 夜间双邻近顶灯衰减。
  4. 已实拍验收正对主窗、左侧座、右侧座与 `?wallpaper=1` 四种画面，零穿模、零 WebGL/控制台错误，并已同步至本机 Wallpaper Engine 目录。

---

### M2 · 稳定三层植被与林荫光斑（独占目录：`src/vegetation/`）— ✅ 已完成并验收
- **现有文件**：`src/vegetation/atlas.js`、`src/vegetation/vegetation.js`
- **已落盘成果**：
  1. 彻底废除百米旋转林墙纸片，全部树卡改为**固定世界朝向**（不随相机旋转），用 WebGL2 实例化渲染按距离分三层：近层 `≤45 m` 交叉双面片（12 顶点/实例 + 微风顶点摆动）、中层 `45–400 m` 固定朝向轨道单树（宽林团自动拆为 9–16 m 错位单树 + 随机秋色色偏与太阳/天光照明）、远层 `>400 m` 两侧 4 条连续噪声树冠剪影林带（`430 m` / `620 m`，零远景离散树卡）。
  2. `createAlphaCoverageTexture` 手动上传 11 级保 alpha 覆盖率 mipmap（阈值 `0.38` + RGB 按 alpha 加权防黑边 + 边缘渗色），配合 `SAMPLE_ALPHA_TO_COVERAGE`、`fwidth` 锐化、64 m 分块视锥剔除与 4×4 Bayer 抖动淡出（远边界 `420–520 m`，湖面基准 `WORLD_API.waterLevel ?? -14`）。
  3. 一次性烘焙 `2048 × 64` 滚动光斑遮罩 `frame.tex.komorebi`（覆盖 `3024 m`，累计右侧 5–95 m 树冠投影与碎叶噪声，与 M1 `uTravel` 采样实时联动）。
  4. 已在浏览器实拍验证稻原、白桦林间、湖岸薄暮与 `?only=vegetation`，零闪现/穿插/控制台错误，并同步本机 Wallpaper Engine。

---

### M3 · 精细北海道地景与水面（独占目录：`src/terrain/`）— ✅ 已完成并验收
- **现有文件**：`src/terrain/tunnels.js`、`src/terrain/countryside.js`、`src/terrain/terrain.js`
- **已落盘成果**：
  1. 北海道标志性地标：12 处主农舍及附属农舍升级为复折坡屋顶（红/蓝/风化铁皮 + 白色檐板/窗框），5 座大型谷仓配带爬梯圆柱筒仓；14 组白色缠膜牧草卷（`m = 23`）散落于两侧收割田块；新增独立窗玻璃材质（`m = 22`），夜间柔和点亮暖橘色 HDR 窗光。
  2. 程序化精细地表与水面：农田加入 `fwidth` 抗锯齿垄沟、割茬纤维、地块色差与湿斑、草边田埂（`m = 24`）；湖岸在 `-14.0 m` 以上 `1.4 m` 内自动过渡为湿砾带；湖面（`m = 12`）改三层方向波纹 + 岸/洲平缓衰减 + Schlick 菲涅尔反射天空全景与日照碎光；路基（`m = 15`）加入碎石道砟与抗锯齿木枕。
  3. 保持无电线杆/无悬垂电线，完整保留沿线经典看点与 `bake_landlight.cjs` 兼容，`WORLD_API` 补充导出 `waterLevel: -14`。
  4. 已在浏览器实拍验证稻原、湖岸薄暮与旭岳初冠雪路段，谷仓暖窗、牧草卷、湿岸与菲涅尔波纹均正常呈现、零报错，并同步本机 Wallpaper Engine。

---

### M4 · 大气透视雾、物理玻璃与电影后处理（独占目录：`src/atmos/`、`src/glass/`、`src/post/`）— ✅ 已完成并验收
- **现有文件**：`src/atmos/{calendar,panorama,sky}.js`、`src/glass/{companions,glass}.js`、`src/post/post.js`
- **已落盘成果**：
  1. 统一三套天空大气与调色表（`atmos/sky.js`）：基础网格雾系数降至 `0.00024` 防双重叠加；朝霞/粉天/星夜分别配置空气雾、贴湖盆薄岚（`-14 m` 起算高度衰减）、太阳 Mie 前向散射、泛光阈值/强度与 `lift/gamma/gain/sat` 电影感调色参数。
  2. 物理玻璃与克制的双人倒影（`glass/glass.js`）：按车内外亮度比与 Schlick 菲涅尔控制倒影强度；白天通透、夜间开阔段压至极克制的 `0.14`（星湖与远岸谷仓清澈不糊）、进隧道平滑升至 `0.90` 清晰浮现莲子与梅莉侧影；逆光微尘按窗面米制 `1:1` 采样且恢复全部 GL 状态。
  3. 深度+高度空气透视雾与选择性泛光后处理（`post/post.js`）：`exterior_post` 按 24 位深度重建真实距离与海拔，地平线雾色直接从天空全景 `v = 0.515` 采样融合，天空像素透传、洞内关雾；`final_post` 维护 1/4 分辨率双缓冲选择性泛光（软阈值提亮亮云缘/日照碎光/夜间暖窗/顶灯）+ ACES 色调映射 + 分天空调色 + 柔和暗角与动态细颗粒。
  4. 全链路实拍验收通过（开阔星湖通透无脏影、短隧道双人倒影清晰柔和、远岸谷仓暖窗带柔和泛光、山脚空气薄岚层次自然、`?wallpaper=1` 满屏无错），已同步本机 Wallpaper Engine。

---

## 5. 阶段 2 收尾与后续维护提示

- **已完成收尾**：`src/preview.jpg` 已优化至 `1280×720`（~116 KB），将最终单文件 `dist/index.html` 从原 8.96 MB 压降至 **~8.17 MB**（在全套 WebGL2 画质升级后反降 800 KB）；Wallpaper Engine 帧率省电直接复用宿主自带 `general.fps` 回调（`src/core/ui.js`），不重复造属性开关。
- **未清理远端旧分支**：GitHub 远端仍保留 4 个早期历史分支（3 个已合入 `main`，1 个 `experiment/dream-sky`），等用户指令再决定是否删除。

---

## 6. 本机环境与常用命令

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

## 7. 协作约定（Antigravity 本地调度用）
- **子代理模型**：本地优先调用官方 **`gpt-6.2-astra`**（`high` 强度，当前账号已授权使用 priority/fast 模式）；撞官方额度时**立即暂停通知用户换号或用重置卡，不自动回退中转通道**。
- **推进策略**：后续迭代保持按模块目录精简范围调用，提交前由 Antigravity 复核代码与浏览器实拍，同步本机 Wallpaper Engine 并推送 `main`。
