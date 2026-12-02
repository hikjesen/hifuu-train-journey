# 秘封的列车旅行 · Antigravity 状态交接与模块施工手册

> **单一事实源**（面向 Antigravity 统筹者与任意环境下的代码子代理）。
> 项目为无网络依赖的单文件离线 HTML 动态壁纸与交互式 3D 观景铁路（北海道秋日 · 大雪山旭岳），采用纯原生 JS + **WebGL2**（4× MSAA + 24 位深度 + `RGBA16F` 线性 HDR），服务于桌面浏览器与 **Wallpaper Engine** 网页壁纸宿主；不支持 WebGL2 时退回内嵌静态 `preview.jpg`。

---

## 1. 当前状态与架构总览

- **已完成里程碑**：
  - **阶段 0**：WebGL2 模块化地基（`config/`、`core/`、`tools/assemble.py`）。
  - **阶段 1（M1~M4）**：车厢精修与实时着色 / 稳定三层实例化植被与林荫光斑 / 北海道地景与菲涅尔湖面 / 深度空气透视雾、物理玻璃双人倒影与选择性 Bloom 后处理。
  - **阶段 2**：保底预览图瘦身与 Wallpaper Engine 宿主帧率/属性整合。
  - **阶段 3（本次已合入 `main`）**：
    1. **车内移轴主视角与稳像**：新增 `uShift` 垂直移轴投影（`pitch = 0` 保证木窗框竖线绝对笔直），默认机位退至过道距玻璃 `1.70 m`、壁纸模式退至 `1.90 m`；放宽 21:9 宽屏横向视场上限至 `60°`（不再裁切上窗框）；鼠标视差改为眼位平移；列车微晃仅作用于窗外 Pass，车厢保持稳定。
    2. **真线性 HDR 天空与朝霞/粉天增强**：移除天空合成前 sRGB `0~1` 截断，`sphereColor()` 直接返回线性 HDR（并移除 `sky.js` / `terrain.js` 外层重复 `toLinear`）；朝霞与粉天新增太阳 HDR 日晕、云朵银边、随风飘动云边细丝与地平线透亮带。
    3. **真实星表 + NASA 4K 银河 + 低挂峨眉月**：基于公开 **Yale BSC5** 与 **NASA SVS 4851 无星点 4K EXR**，按北海道北纬 `43.7°`、10 月下旬 19:30（LST `21h45m`）、车窗朝西南偏西 `250°` 烘焙：
       - `src/atmos/stars_data.js`：2,950 颗可见半球真星（8 字节/星，31.5 KB）；
       - `src/starfield.webp`：双带 `2048×1024`（195.8 KB）——上半带纯净银河+Great Rift 暗尘供天空穹顶，下半带含色温亮星供湖面反射；
       - `src/atmos/stars.js`：`gl.POINTS` HDR 点精灵星场（星等亮度级差、黑体色温、低空消光、轻柔闪烁、云山自动遮挡）；低挂峨眉月定位在旭岳右上晴空区（方位角 `21.5°`、仰角 `16.8°`、半径 `0.52°`）。
    4. **预览参数与产物**：`src/core/ui.js` 支持 `?sky=gold_dawn|pink_sky|starry_night&t=<秒>&paused=1&view=window|left|right`；打包后 `dist/index.html` 为 **7.71 MB**（较阶段 2 反降 ~450 KB），已全天色实拍验收（0 报错）并同步本机 Wallpaper Engine。
- **构建方式**：零 npm / 零 Vite / 零 `node_modules`。`tools/assemble.py` 按顺序拼接 `src/config/*.js` → `src/core/{math,geometry,webgl,frame}.js` → `atmos/` → `terrain/` → `vegetation/` → `cabin/` → `glass/` → `post/` → `src/core/{engine,ui}.js` 并内联贴图，生成 `dist/index.html`。
- **核心渲染管线（`src/core/engine.js` 固定 6 Pass）**：
  1. `exterior`：窗外 4× MSAA HDR FBO（`near = 1.5 m`、`far = 2600 m`，使用带微晃的 `exteriorFrame`），按序绘制 `terrain` → `vegetation` → `atmos`（天空穹顶 + 夜间 `gl.POINTS` 星场，深度 `1.0` + `LEQUAL`）。
  2. `resolve`：`blitFramebuffer` 解析出单采样 `frame.tex.exteriorColor` 与 `frame.tex.exteriorDepth`。
  3. `exterior_post`：绑定 `sceneColor`（关深度，使用 `exteriorFrame`），基于 24 位深度与 `uShift` 射线重建执行空气透视雾、贴湖盆薄岚与太阳 Mie 散射。
  4. `cabin`：清空深度、开深度测试，使用无晃动的稳定 `frame` 与独立近裁面 `near = 0.06 m` 绘制车厢。
  5. `glass`：在 `sceneColor` 上混合主窗物理菲涅尔反射、隧道/夜间双人倒影与逆光微尘。
  6. `final_post`：1/4 分辨率双缓冲选择性 Bloom → ACES 色调映射 → 分天空调色 → 柔和暗角与动态颗粒 → sRGB 编码输出。

---

## 2. 目录与共享契约（分支并发防冲突红线）

### 核心文件与共享符号

| 文件 | 提供的全局符号 / 契约 |
|---|---|
| `src/config/world.js` | `TRAIN_SPEED = 14`、`DURATION = 216`、`LOOP_LENGTH = 3024`、`LAND_LIGHT`、`PANE_Z = 1.52`、`WINDOW_RECT`、`CAMERA_VIEWS`（含 `window.wallpaper` 与 `shift`） |
| `src/core/math.js` | `TAU`、`DEG`、`clamp`、`smooth`、`lerp`、`sub3`、`cross3`、`norm3`、`paint`、`cameraFrame`、`noiseSheet` |
| `src/core/geometry.js` | `LabelSheet`、`Geometry`（`tri`, `vtri`, `quad`, `box`, `cyl`, `sphere`, `label`, `tree`） |
| `src/core/webgl.js` | `PERSPECTIVE`（含 `uShift` 移轴投影）、`MESH_VS`、`LINEAR_COLOR`、`SCREEN_VS`、`compileProgram`、`useProgram`、`cameraUniforms(frame, near)`、`createTexture2D`、`createMeshBuffers`、`drawMeshes`、`RenderTargets` |
| `src/core/frame.js` | `registerModule({ id, order, init(gl, ctx), update(frame), draw(passId, frame) })`、`WORLD_API = { heightAt, treeMask, boreCover, bores, collectTrees, waterLevel }` |
| `src/core/engine.js` | 每帧构建稳定 `frame` 与带微晃 `exteriorFrame`，驱动 6 Pass |
| `src/core/ui.js` | 三视角平滑切换、壁纸鼠标视差、行程簿、列车声、Wallpaper Engine 属性、URL 调试参数（`?wallpaper=1&sky=&t=&paused=1&view=`） |

### 跨模块固定接口约定

1. **`tools/assemble.py` 自动收录**：各模块目录内按文件名排序自动拼接，可自由增删模块内子文件而无需改动 `assemble.py` 或 `engine.js`。
2. **线性 HDR 空间纪律**：`sphereColor(d, starBlur)` 直接返回线性 HDR 颜色（无 `[0, 1]` 截断），调用方严禁再包一层 `toLinear(...)`。
3. **双带 `src/starfield.webp` 契约**：`2048×1024`，`UNPACK_FLIP_Y_WEBGL = true`；上半带（GL `v ∈ [0.5, 1.0]`）为无星点银河供天空穹顶（`starBlur < 0.5`），下半带（GL `v ∈ [0.0, 0.5]`）为银河+色温亮星供湖面/玻璃反射（`starBlur >= 0.5`）。
4. **`STAR_CATALOG` 契约**：`src/atmos/stars_data.js` 导出 `{ count, data }`（base64 小端序 8 字节/星：`int16 x,y,z` + `uint8 magByte, bvByte`），`stars.js` 在 `init()` 中解码。
5. **GL 状态恢复纪律**：任何模块在 `draw()` 中改动 `BLEND`、`SAMPLE_ALPHA_TO_COVERAGE`、`depthMask`、`depthFunc`、`cullFace` 或纹理槽位，必须在 `try/finally` 中完整恢复。

---

## 3. 阶段 4 迭代与接续进度

> **阶段 4 总目标**：在**不影响 60fps 流畅度与单文件体积红线**的前提下，精准拉近主视角构图、彻底修平远山景深穿模/断层，并对窗外全部地景模型、地面材质与近中景植被做系统性的精细度跃升。
> 以下拆为 **5 个清晰子任务（T1 ~ T5）**，文件边界尽量解耦，可按顺序推进或按目录并发执行。

### T1、T2 交接记录

开发分支 `stage4/window-framing-and-foothills` 从 `main` 的 `e66c9ef` 起步，已依次完成 T1 和 T2。后续施工从 **T3 地面与岸线** 接续。切到本分支后运行 `python3 tools/assemble.py` 即可获得本轮的离线成片。合入主分支时再统一提交 `dist/index.html`。

| 项目 | 可复查结果 |
|---|---|
| T1 主窗 | 16:9 观景画面在玻璃处覆盖 `x = ±1.211 m`、`y = 0.778～2.141 m`。主窗左右保留窗帘，桌上能同时看到手帖、两张票、皮箱、围巾、帽子和保温罐。默认朝霞画面（38 秒）峰顶到窗框的天空约占画面高 7.9%。 |
| T1 壁纸与宽屏 | 壁纸眼位再退 10 cm，鼠标视差以玻璃平面为准。16:9 壁纸把指针推到四角时，最近车票下沿仍留有至少 5.9% 的屏高。21:9 优先保住峰顶和桌面，裁去部分上下窗框。尺寸按实际观景区域计算，带播放栏的浏览器也会重新取景。 |
| T2 远岸与林带 | 从距轨道 380 m 处逐渐收低外坡，430 m、620 m 两层林带的冠缘随地形和林间空隙起伏。按主窗视域采样，10、38、56、124、168 秒的远林最高仰角依次为 **1.70°、1.70°、1.72°、1.75°、1.78°**，原为 3.87°、4.69°、5.52°、4.89°、4.95°。 |
| T2 山脚衔接 | 远岸按离轨横距和相对高度渐入同一方向的全景山脚色，到 900 m 完成衔接。天空、湖面、星点遮挡和远岸共用山体投影，隧道口内可见的远山也走这条路径。远林仍用一次合批绘制，三角形从 9,856 降至 9,132。 |

金色朝霞、粉天、星夜各复查了上述五个时间点，另看了进出洞与连续移动片段。16:9、16:10、21:9 和桌面 1920×1080、2560×1440 视口的离线实拍均通过，未见 WebGL 或控制台报错。成片为 **7,717,977 字节**。本轮用 Chromium 软件 WebGL2 验证。目标机器的 Wallpaper Engine 仍需实测 1080p / 1440p 持续 60 fps。

### T3 ~ T5 收尾验收记录（`stage4/fields-and-farms`）

`stage4/fields-and-farms` 基于 `147639a`（T1+T2）顺序完成了 T3、T4、T5 及实拍缺陷修复，**阶段 4 全部 5 项子任务已开发并实拍验收通过**（待统一合入 `main` 并提交 `dist/index.html` 与同步 Wallpaper Engine）：

| 项目 | 已完成与复核结果 |
|---|---|
| T3 地面、岸线与接触阴影 | 打散农田等距条纹，补麦茬/微法线扰动、田间车辙与碎石路肩；按真实湖床细化湿砾石岸滩、浅水透底与水渠石岸；稀疏 32 m 页表烘焙斜坡贴地接触阴影（含浅水湖底）。并修复了湖面近岸周期波纹导致的棋盘格反射（改用双层反向平流噪声梯度 + 掠射角/距离衰减）。 |
| T4 中近景模型精修 | 68 个牧草卷改为 18 段收口 + 局部坡面正交基贴地（低侧入土 ≥6 cm）+ 星夜去荧光蓝；重构双坡立体稻架与散落稻捆；区分农舍/谷仓建筑细部（挑檐、山墙木桁、百叶、石砌勒脚、门廊与夜间暖光檐灯）及完整筒仓护笼/滑槽；补全农桥双层木栏/砌石桥台与 4 块护墩、主窗外弯可见老木栈桥（`x = 741 m`，带绕绳系船木桩）与 31 块主沙洲可见漂石。静态地形维持 360 分块，零新增 Draw Call。 |
| T5 近中景植被与草灌实例化 | 复用原 `1024×1024` 图集闲置槽位 `species 3 / 5` 绘制湖岸秋日芦苇与北海道低矮灌木，删去弃用林卡循环，精修 `species 7` 芒草及近景树干/叶簇；新增 1,462 簇路肩/坡肩/可见沙洲/树脚草灌实例（芦苇 228、灌木 518、芒草 716，分距 Bayer 淡出 + 列车尾流摆动，木漏日投影仅统计乔木）；着色器补足树脚/草脚环境遮蔽、白天柔和透叶暖辉、星夜冷调收敛与远林柔化，GL 状态已纳入 `try/finally` 恢复。 |

真实 WebGL2 浏览器终审实拍（`t=10` 粉天、`t=31` 粉天水波、`t=38` 朝霞、`t=53` 栈桥与沙洲芦苇、`t=56` 星夜壁纸、`t=168` 21:9 宽屏）全部通过，0 控制台 / WebGL 报错；阶段 4 完整离线包 `dist/index.html` 为 **7,741,384 字节（7.74 MB）**。

---

### T1 · 主视角再拉近与黄金画框微调
- **独占目录/文件**：`src/config/world.js`、`src/core/engine.js`、`src/core/ui.js`
- **背景与问题**：
  - 阶段 3 退到 `z = +0.18 / +0.38` 后虽然完整露出了四边窗框，但画面略显“太远”，露出了整排双人绿绒椅、左右相邻副窗和一整条顶部行李架，导致窗外大雪山与桌面道具占比偏小。
  - 用户已给出明确目标构图（接近在当前版本稍微拉近一档的效果）：**亲近、聚焦主窗、保留明确的车内窗框沉浸感而不分散注意力**。
- **目标构图指标（16:9 下玻璃平面 `z = -1.52 m` 处的投影范围）**：
  - **横向**：约 `x ∈ [-1.20, +1.22]` —— 完整包含主窗开口（`±1.105 m`）与左右内侧半拢窗帘（`±1.135 m`）及深色窗框边，**裁在相邻副窗之前**，不露左右副窗；
  - **纵向**：约 `y ∈ [0.80, 2.14]` —— 下方保留桌面与全套道具（手帖、车票、皮箱、紫围巾、莲子帽、保温罐）紧贴底栏/任务栏上方，左右仅露**绿绒座椅最靠窗的一角头枕**（各约占底角 10~12%），上方刚好露到**深色上窗框胶条/木框边**，不露冗长的顶部行李架网格；
  - **天际呼吸感**：确保大雪山旭岳雪峰顶端与上窗框之间保留 **4%~8% 的清透天空余量**，不要像纯缩放那样让山顶擦到窗框顶边。
- **建议参数起点与校验要求**：
  - 保持 `yaw = 0`、`pitch = 0` + 垂直移轴 `uShift`（窗框竖线绝对笔直）；
  - 方案 A（默认）可从 `eye ≈ [0, 1.33, -0.08 ~ +0.02]`（距玻璃 `1.44~1.54 m`）、`fov ≈ 46°~50°`、`shift ≈ [0, -0.13 ~ -0.18]` 起步微调；
  - 方案 B（`?wallpaper=1`）略退 `8~12 cm`（为桌面任务栏与 16:10 / 21:9 留出余量，仍不露多余行李架）；
  - 实拍核对 16:9、16:10、21:9 以及鼠标视差极值下无穿模、山顶不贴窗框、峨眉月（`21.5°, 16.8°`）与银河均仍在主窗舒适构图区内。

---

### T2 · 远山穿模感与景深断层修复
- **独占目录/文件**：`src/terrain/countryside.js`（远岸高程与边界过渡）、`src/vegetation/vegetation.js`（远层剪影林带 `430 m / 620 m`）、`src/atmos/panorama.js`（远山视差与仰角衔接）、`src/post/post.js`（如远景空气雾混合需微调）
- **问题定位（经实拍与源码核对）**：
  1. **3D 远岸/林带与全景大雪山底座硬切穿插**：3D 地景网格在 `d ≈ 400~900 m` 处戛然而止，`vegetationBelts` 在 `z = -430 m / -620 m` 拉出连续剪影墙，而大雪山旭岳画在深度 `1.0` 的全景图上。实拍（如 `t = 38` 稻原段与 `t = 56` 湖岸段）在大雪山下半坡能明显看到一道**横向暗带错层与轮廓穿切**，列车行进时因 3D 远坡视差与全景 `mountainUV` 视差不同步，观感类似“山体穿模”。
  2. **山顶仰角与全景贴合**：镜头拉近后旭岳主峰顶缘容易贴近上窗框，且全景远丘基线与 3D 远岸高度在部分路段（如出洞/湖岸）衔接不够平滑。
- **改造方案**：
  1. **统一远岸与全景山脚仰角包络**：审计 `countryside.js` 外缘（`d > 380 m`）的最高仰角曲线和 `vegetationBelts`（`430 m / 620 m`）高度，压低或柔化会切入全景雪山腰部的尖锐剪影，使其严格贴合大雪山山脚林线之下；
  2. **远景软融合（Fog-to-Horizon Seamless Blend）**：让 `z > 400 m` 的远景林带与最远层 3D 丘陵顶部/远端按距离和高度平滑融入 `exterior_post` 地平线雾色（消除生硬的黑剪影边），并校准 `panorama.js` 中 `mountainUV` 的视差系数与低仰角偏移；
  3. **多路段实拍校验**：在 `t = 10`（稻原）、`t = 38`（牧草卷段）、`t = 56`（湖岸）、`t = 124`（白桦林）、`t = 168`（旭岳初冠雪）五个节点逐一检查远山腰线过渡，彻底消除“横切穿模感”。

---

### T3 · 窗外地面微地形、岸线与接触阴影精细化
- **独占目录/文件**：`src/terrain/countryside.js`、`src/terrain/terrain.js`
- **当前短板**：
  - 农田近看呈规则平直的“百叶窗式宽条纹”，缺少微起伏、地块边缘杂草/碎石过渡、田间土路车辙与碎石路肩细节；
  - 湖岸与水渠转折偏折线多边形，浅水过渡与湿润砾石带层次不足；
  - 地面放置物（牧草卷、稻架、农舍、谷仓、桥墩）缺乏贴地暗影，在夜色或逆光下有轻微“飘浮感”。
- **改造方案（高性能，几乎零新增 Draw Call）**：
  1. **农田与地表着色升级（`terrain.js`）**：打散等距条纹，引入多尺度程序化土壤/麦茬/割草纹、方向性微法线扰动（增强斜阳与夜色下的颗粒立体感）、不规则地块边缘草带与湿土色斑；
  2. **路基、田间小道与水岸细化（`countryside.js` + `terrain.js`）**：丰富碎石道砟坡脚与草甸衔接、细化湖岸湿砾石滩与浅水区透底渐变（岸边由浅清绿/砾石色过渡到深湖蓝）、给水渠补充护岸石块与碎草坡；
  3. **零开销贴地接触阴影系统**：仿照车厢 `contact(...)` 或复用地形顶点色/轻量暗影贴片，在所有牧草卷、稻架支柱、农舍/谷仓/筒仓基脚、桥梁桥墩处写入柔和接触阴影暗圈，立竿见影消除“浮空感”。

---

### T4 · 窗外中近景模型精细化（静态合批，零新增 Draw Call）
- **独占目录/文件**：`src/terrain/countryside.js`、`src/terrain/terrain.js`
- **当前短板**（在实拍 `t = 38` 等近景路段最明显）：
  - **白色缠膜牧草卷（`wrappedBale`）**：目前是 12 边光滑直圆柱，夜间显得过度发蓝发亮，像一排塑料桶浮在田里；
  - **稻架（`strawRacks`）**：细直几何杆件，缺少饱满稻捆层次与斜撑结构；
  - **农舍 / 谷仓 / 筒仓 / 农桥 / 湖岸小景**：体块轮廓偏简单方盒，缺少建筑细部。
- **改造方案**：
  1. **牧草卷精修**：提升圆周分段（如 18~20 段）并加入轻微腰部鼓包与端面倒角收口；在 `terrain.js` `m = 23` 材质中加入真实缠膜重叠褶皱、微粗糙高光与**夜间压暗去过饱和蓝偏**（使其呈现自然的冷灰白月光质感而非荧光蓝），叠加 T3 贴地接触阴影；
  2. **稻架与田间道具精修**：重构稻架为立体双坡稻束阵列（带不规则下垂穗边、横梁与交叉斜撑木桩、少量散落捆垛），远近层次分明；
  3. **北海道农舍 / 谷仓 / 筒仓 / 桥梁 / 湖畔设施精修**：
     - 农舍与谷仓：增加真实挑檐封板、山墙三角木桁与通风百叶、窗框窗棂、石砌/混凝土勒脚基础、入口小门廊与夜间柔和暖光檐灯、院落低矮木栅栏或储柴棚；
     - 筒仓：细化圆顶穹顶分瓣、竖向加强筋、卸料滑槽与带护笼爬梯；
     - 农桥与湖岸：补足桥面木栏杆/护石、湖边老木栈桥与系船木桩、零星岸边漂石；
  4. **性能纪律**：所有精细模型全部写入现有 `Geometry` 按空间分块的静态合批缓冲，**不新增额外 Shader Pass，不新增每帧 JS 计算**，总顶点数增幅控制在合理范围（单文件增量极小，显存可控）。

---

### T5 · 近中景植被层次与路肩芒草/芦苇实例化
- **独占目录/文件**：`src/vegetation/atlas.js`、`src/vegetation/vegetation.js`
- **当前短板**：
  - 近轨道草坡与湖岸缺少低矮的立体草簇/芒草/芦苇过渡，贴近窗口的地面显得略光秃；
  - 近景双面片树卡底部缺少根部压暗与树干立体质感，近看偶有“纸片感”；
  - 远景剪影林带色彩较平，与 T2 远山衔接时易显黑硬。
- **改造方案（纯实例化，1~2 次 Draw Call）**：
  1. **近景芒草 / 湖岸芦苇 / 田埂灌木实例化**：在 `atlas.js` 中增加高精细度秋日芒草穗、湖岸芦苇与低矮灌木丛贴图格，在 `vegetation.js` 中按路肩、田埂、水渠边、湖岸线生成近景实例化交叉簇（单一 `drawArraysInstanced` 批 + 随列车风压与微风的柔和顶点摆动 + `40~90 m` Bayer 抖动淡出）；
  2. **近中景树卡质感增强**：优化 `atlas.js` 秋叶枝簇层次与树干纹理，在 `vegetation.js` 片元着色器中加入**树冠底部环境遮蔽渐变（树脚压暗防发飘）**、更自然的背光透叶暖辉（朝霞/粉天）与夜色冷调统一；
  3. **远景林带柔化**：配合 T2 给 `430 m / 620 m` 远层林带加上更细碎的冠层起伏与高度渐变色，使其柔和衔接到大雪山山脚。

---

## 4. 性能、体积与质量红线（所有阶段 4 任务必守）

1. **流畅度红线**：1080p / 1440p 下必须维持稳定 60fps（Wallpaper Engine 省电模式无掉帧）；禁止把单个静态道具拆成独立 `drawArrays` 调用，禁止在每帧 `draw()` 里创建临时数组/对象或重传大型 VBO。
2. **单文件体积红线**：当前 `dist/index.html` 为 **7.71 MB**；阶段 4 全部完成后尽量控制在 **8.5 MB 以内**，优先用程序化几何 + 紧凑着色器 + 复用图集，不盲目塞入高分辨率位图。
3. **分支与提交纪律**：
   - 严禁引入 npm / Vite / 第三方库；不往仓库落盘临时验收报告、哈希校验脚本或截图文件；
   - 多分支并发开发时严守模块文件边界，分支提交前不提交 `dist/index.html`（合入 `main` 后统一重打包并同步 Wallpaper Engine）。
4. **最小必要验证**：每个子任务完成后对改动 JS 跑 `node --check`，跑 `tools/assemble.py` 确认打包无错，并在浏览器用 `?sky=gold_dawn&t=38&paused=1`、`?sky=starry_night&t=56&paused=1`、`?wallpaper=1` 等参数实拍验证 0 WebGL/控制台报错、无穿模、流畅度达标。

---

## 5. 本机环境与常用命令

- **Python 3.12**：`C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe`（含 `numpy`、`PIL`）
- **Node.js**：`node` v24.14.0 在 PATH
- **常用构建与同步命令**：
  ```powershell
  # 重建 dist/index.html
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py

  # 同步到本机 Wallpaper Engine（自动保留用户已选的 sky / view / parallax）
  & "C:\Users\HiKJeSen\AppData\Local\Programs\Python\Python312\python.exe" tools/assemble.py --wallpaper-dir "D:\Program Files (x86)\Steam\steamapps\common\wallpaper_engine\projects\myprojects\Hifuu-Train"
  ```
- **URL 调试参数**：
  - `?wallpaper=1`（壁纸模式方案 B）
  - `?sky=gold_dawn` / `?sky=pink_sky` / `?sky=starry_night`
  - `?t=38&paused=1`（定格任意时间点，如 `10` 稻原、`38` 牧草卷、`56` 湖岸、`124` 白桦林、`168` 旭岳初冠雪）
  - `?view=window` / `left` / `right`
  - `?only=cabin` / `vegetation` / `terrain` / `atmos`
- **未清理远端旧分支**：GitHub 远端仍保留 4 个早期历史分支（3 个已合入 `main`，1 个 `experiment/dream-sky`），等后续指令再决定是否删除。
