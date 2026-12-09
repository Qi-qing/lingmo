# 泠墨 · 美术资产交付清单（assets/manifest.md）

> 交付方：美术线（AI 生成）。格式纪律见 `docs/泠墨-美术资产交付规格.md`；接入规范见泠-20。
> 本批为泠-20 首批静态贴图：宣纸基材 + 墨系素材。动效全部代码实现，素材只出静态源图。
> 所有图已去「AI 生成」角标水印；墨系素材默认按 multiply 正片叠底上纸底使用（开发端做白场归一化）。

## 本批清单（泠-20 · 2026-11-12）

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `paper/paper-bg.png` | 1920×1072 | 全局纸底（标题页/UI 骨架） | 整屏底图；白场归一化基准 | 泠-20 · 纸底 |
| `paper/wash-01.png` | 1024×1024 | 呼吸底图墨晕丛 A（均衡圆形态） | multiply；scale 0.95–1.08 + alpha 波动，噪声错相 | 泠-20 · 呼吸底图 |
| `paper/wash-02.png` | 1024×1024 | 呼吸底图墨晕丛 B（横向拉长态） | 同上 | 泠-20 · 呼吸底图 |
| `paper/wash-03.png` | 1024×1024 | 呼吸底图墨晕丛 C（紧实浓心态） | 同上 | 泠-20 · 呼吸底图 |
| `ink/ink-bead.png` | 1024×1024 | 墨珠本体（note 字底） | 仅作字底衬，不承担字形；multiply | 泠-20 · 墨珠 |
| `ink/splat-cluster.png` | 1024×1024 | 溅墨粒子源（6 主点 + 卫星碎点） | 切块为粒子源；败笔飞散/回吸汇聚全代码 | 泠-20 · 溅墨 |
| `brush/brush-dry-white.png` | 1536×864 | 枯笔飞白纹理（横贯笔触） | multiply 叠底 | 泠-20 · 枯笔 |
| `seal/seal-paste.png` | 1024×1024 | 印泥肌理材质小样 | 供印章/结算染色取材；深朱红 | 泠-20 · 印泥 |

## 开发端预处理产物（泠-80 白场归一化 · 2026-11-23）

| 文件 | 源 | 用途 | 处理 |
|---|---|---|---|
| `paper/wash-01-norm.png` | `wash-01.png` | 呼吸底图墨晕丛 A（运行时实际接入版） | 白场 `[230,219,202]` → 255（全图 p97 直方图估计），回读验证 p97 = `[255,255,255]` |
| `paper/wash-02-norm.png` | `wash-02.png` | 同上 B | 同上 |
| `paper/wash-03-norm.png` | `wash-03.png` | 同上 C | 同上 |

> **实现口径**：`file://` 下 canvas 读取本地 PNG 会被 taint，故白场归一化在资产预处理阶段离线完成（Pillow），运行时仅 CSS `mix-blend-mode: multiply` + `<img>`，零像素读取、零 fetch。原图保留不覆盖；`index.js` 的 `WASH_SOURCES` 引用归一化版。

## 标题字素材（2026-11-21 · 由截图抠图修复）

| 文件 | 视窗尺寸（viewBox） | 用途 | 接入要点 | 来源 |
|---|---|---|---|---|
| `title/title-char-ling.svg` | 1280×1146 | 标题「泠」单字（矢量转曲，主用） | 纯 path 轮廓，`fill="currentColor"` 由 CSS 继承墨色；带 viewBox 可无损缩放；轮廓与原 PNG 重合度 IoU 0.99 | 下方 PNG 描摹 |
| `title/title-char-mo.svg` | 462×638 | 标题「墨」单字（矢量转曲，主用） | 同上；源图低清，IoU 0.89，仍完整可辨 | 下方 PNG 描摹 |
| `title/title-char-ling.png` | 1280×1146 | 标题「泠」单字（位图备份） | 透明底；笔画归一墨黑 #141414；源为笔顺 GIF 截图 | 用户提供截图 |
| `title/title-char-mo.png` | 462×638 | 标题「墨」单字（位图备份） | 透明底；保留原图灰绿墨色；源为褐布纹截图 | 用户提供截图 |

> **矢量定稿（2026-11-21 修订）**：按用户拍板，标题两字改为 SVG 转曲，SVG 为主用版本，PNG 降为位图备份。两 SVG 均为纯 `<path>` 轮廓（非内嵌位图），`fill="currentColor"` 便于代码端按墨色 token 取色（焦墨可设 `color:#141414`）。描摹采用平滑参数（filter_speckle=8 / corner_threshold=35），已渲染回读验证：字形完整、边缘干净、透明底无杂点。墨字受原图低清所限笔画略有黏连，属源图固有损耗，非描摹瑕疵。
> 接入提示：SVG 内无硬编码色值，直接用 CSS `color` 或 `fill` 控制即得五档墨色；若走 multiply 叠纸底，与其余墨素材一致处理。
>
> **接入实态（2026-11-30 修订）**：index 实装改为 **PNG 直显**（`background-image`，泠=墨黑原色 / 墨=灰绿原色，泠-72.4）。原因：CSS `mask-image` 路线（泠-79）在 file:// 下渲染不可靠（实测 mask 对本地 PNG/SVG 均可能整体失效，泠字因此缺失）；mask 上色如未来需要，须以重制资产或 filter 方案替代，不恢复 mask。

## 目录 hover 图案（2026-11-30 · 泠-20 风格锁定，白底稿）

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `ui/hover-jiandu.png` | 1024×1024 | 园门目录「风雅」hover 洇开图案（竹简，横向半展开 + 细绳，简条空白无字） | **透明底 RGBA**（墨色 alpha 提取，白底已抠净，不依赖混合模式）；本体浅墨化 ×0.55 | 泠-20 · hover 稿 |
| `ui/hover-biyan.png` | 1024×1024 | 园门目录「飞白」hover 洇开图案（笔砚，笔斜搁砚上笔尖触墨池）——**暂留资产未接入**：2026-11-30 用户指令解绑飞白 hover，飞白为「未启」不显影；将来点亮飞白再把此图加回 `HOVER_BLOOM_SOURCES.feibai` | 同上；首版底部水印带已清 | 泠-20 · hover 稿 |

> **修订记录（2026-11-30 二稿 · 已接入）**：用户拍板 hover 洇开**不用几何渐变**，改为在图案外侧留白处**生图晕染不规则墨点**（image-to-image，主体锁定）。竹简版一次过；笔砚版首稿墨渍过密与竹简版不匹配，减量重出一稿。两稿均复检（无文字 / 无水印 / 无彩色 / 边缘纯白）+ 白场归一化后覆盖归位。**接入实态**：`index.js` 新增 `HOVER_BLOOM_SOURCES`（按 data-id 注入 fengya→jiandu、feibai→biyan），`index.html` `.ink-bloom` 改 420px 居中贴图洇开（scale .45→1 淡入，multiply），径向渐变降级为缺图项兜底。飞白未启故贴图预挂不显，点亮即生效。
>
> **修订记录（2026-11-30 三稿 · 观感返工）**：用户两轮反馈「显示法不对 / 依旧猎奇」。修复三处：① hover 态 transform 补全 translate（原 bug：整值覆盖丢位移，贴图飞位）；② 洇开层改**衬在文字之下**（DOM 先 bloom 后字，字永远清晰）；③ 显影调淡（hover 终态 opacity .42，与墨晕呼吸同量级）。另：竹简贴图本体墨色过浓（淡化后仍如灰板压字），做**灰阶抬亮浅墨化**（墨色浓度 ×0.55，白场不变），与笔砚版轻盈质感对齐。Edge headless 截图对照验证：两图均达成「淡墨晕衬字」。
>
> **修订记录（2026-11-30 四稿 · 用户直接指令改版）**：用户否定「居中大图从小到大浮现 + 白底未抠」实态，指令改为「**右下角淡化进入**」。落地三处：① 两张贴图**白底在资产层抠净**（灰度→alpha 提取，焦墨 #26221C 着色，RGBA，约 69% 像素全透明），不再依赖 multiply 混合；② `.ink-bloom` 弃居中+缩放，改**锚定文字右下角**（首版 right/bottom 各 -130px / 380px → 收紧为 -70px / 360px → **最终定稿 -110px / 270px**）；③ 动画仅 opacity 0→.55 淡化进入，无缩放无位移。最终锚点由用户给的「方案一 / 方案二」两张示意定夺：选方案一（字在上、竹简在下托、字清晰主导），三候选截图比对后取 -110/-110/270（竹简完整不裁切、最贴字）。本条为用户对实态的直接指令，视同对泠-89 待拍板第 1 项「位图 vs SVG」的**位图路线继续**表态（正式归档待 PROMPTS 补录）。
>
> **〔泠-89 裁决 · 2026-11-30 · 历史记录，原文保留〕**：本日一份设计裁决（PROMPTS.md 泠-89）曾要求 hover 改「**二层结构**（底层浅墨晕 + 图案层浮现，`opacity 0→0.6`、离开图案先隐晕后散）+ **图案走 AI 出稿 → 二值化 → potrace → SVG**、**不直接使用位图**」。其后用户以直接指令否定居中大图实态并指定位图路线继续（见上四稿记录），泠-89 的 SVG 化要求**被用户指令实际搁置**；若后续要重启 SVG 化，规格原文见 `docs/泠墨-美术资产交付规格.md` §二〔泠-89 园门 hover 图案〕。
>
> **〔泠-92 收口 · 2026-11-30 · 原文保留〕**：按用户「台账还不是要跟着磁盘来」口径，泠-89 待拍板 2 项**正式关闭**：① 位图实装**按 A 追认**（二 / 三 / 四稿即期末实装，台账与磁盘对齐；二层 / SVG / `0→0.6` 异步退出降级为美术建议、不作验收项）；② 飞白未启 → 笔砚图案不显现，按 2026-11-30 用户解绑指令执行，`hover-biyan.png` 暂留资产不接入。**不改任何代码、不改任何资产文件**。以 `PROMPTS.md` 泠-92、`docs/泠墨-v0.2-期末冲刺交接稿.md` §1.1（修订四）为准。

## 字体资产（2026-11-30 · 泠-63 file:// 内置）

| 文件 | 用途 | 接入要点 | 来源 |
|---|---|---|---|
| `fonts/ZhiMangXing-Regular.ttf` | 行书（菜单大字 / 印章 / 题签 / 副题） | `@font-face` 本地引用，`format("truetype")`；CSS 变量 `--font-brush`；零外链 | Google Fonts · Zhi Mang Xing |
| `fonts/OFL-ZhiMangXing.txt` | 字体许可证 | 随字体分发（OFL 要求），不可删除 | 同上 |
| `fonts/LXGWWenKai-pinyin.woff2` | 拼音专用柔和文楷（左下角 `lingmò`） | 子集化（仅拼音字形，3.4KB），`@font-face "LXGW Pinyin"` `format("woff2")`；CSS 变量 `--font-pinyin`；零外链 | 霞鹜文楷 LXGW（OFL，子集化 web 交付符合其附加许可） |
| `fonts/OFL-LXGWWenKai.txt` | 字体许可证 | 随字体分发（OFL 要求），不可删除 | 同上 |

> **字体更换记录（2026-11-30）**：首版用马善政毛笔楷（Ma Shan Zheng），用户过目对比页后拍板弃用（笔锋凌厉张扬不合气质），换 **志莽行书（Zhi Mang Xing）**；Ma Shan Zheng 的 ttf / OFL 已从 `assets/fonts/` 移除。对比页 `design/font-compare.html`（自包含、字体子集内嵌）选定后已删除。
> **拼音字体新增（2026-11-30）**：用户指令左下角拼音改柔和字体，新增霞鹜文楷子集（仅 `lingmò` 等字形）。大字仍用志莽行书，二者分工不变。

## 转场 / 入场墨晕（2026-11-30 · 第 24 轮：点扩散——静态墨花整体缩放）

> **演进链**：第 22 轮播原片 + 外层叠 scale → 抽动（两重运动）；第 23 轮整屏墨幕只动
> opacity → 不抽但没有「墨涨开」的过程；第 24 轮（本轮）找到两全解：**把原片那朵墨取成
> 一张静态透明图，只让它整体缩放**——画面里同样只有一重运动（GPU 合成的 transform），
> 既不抽、又有「墨从一个小点扩散到整屏」的过程。
>
> **单重运动铁律**：同一画面里只允许一个东西在动。视频解码帧 + 外层 transform 叠加、
> 或 filter 每帧重算，都会让帧间采样变化 → 抽。

| 文件 | 参数 | 用途 | 接入要点 |
|---|---|---|---|
| `transition/ink-spread.png` | 900×442 · 122K · RGBA 透明底 | **旧版转场墨花**（第 24 轮，2026-12-01 起停用；形态偏菊花瓣，保留不删，CSS 旧块已留为文本） | 取 `ink-bloom.mp4` @2.85s 最满帧，按**浓芯（alpha≥0.5）质心**居中裁切补透明边，四边 5% 线性羽化；`#ink-spread` fixed 层，只做 scale .05→2.2 |
| `transition/ink-spread-v2.png` | 900×900 · 131K · RGBA 透明底 | **转场墨花 V2**（2026-12-01 新接入） | 离线程序生成（双层 value noise 扭曲半径 + 软阈值，固定 seed 20261201），不规则墨团、无放射花瓣；`index.html` 新版 CSS 以 `contain` 居中，仍只做 transform/opacity 单重运动；旧 CSS/JS 完整留为注释文本可回退 |
| `transition/ink-dissolve-v3.png` | 960×540 · 209K · RGBA | **转场退场墨散 V3**（2026-12-01 新增，现停用留档） | 离线程序生成（三层 value noise + 中心薄/边缘浓的径向偏置，固定 seed 20261201）；黑色不规则浓淡层，V4 接入后本图不删、留作回退 |
| `transition/ink-dissolve-v4.png` | 960×540 · 196K · RGBA | **转场退场墨散 V4**（2026-12-01 用户反馈"看不到墨色动画"后重出，现行） | 离线程序生成（seed 20261202），加大径向偏置（rad^1.35 × 0.68）让中央成片先透、边缘浓墨留更久，低频噪声幅度放大成片薄区；`#ink-dissolve` 与 `#handoff-dissolve` 两处同版切换；配合 handoff 退场 300ms→620ms，墨散肉眼可见；旧素材 v3 留档不删 |
| `transition/ink-solid.png` | 1920×1200 · 97K · RGB 不透明 | **转场垫底墨** | 原片低频浓淡摊平层；墨花横向半径盖不满视口对角线，靠它在 34–54% 合拢保证整屏 100% 浓度 |
| `transition/ink-title.mp4` | 1344×768 · 24fps · 4.46s · 422K | **入场墨晕**（泠-98 改口径） | **avc1**，白场已归一；`#title-ink-video` **整支播完自然散尽后淡出消失**（泠-98 用户裁决「要么消失要么不动」，废 78% 定格——半淡圆点突兀），multiply、opacity .22、不循环；播放/加载失败直接隐藏 |
| `transition/ink-bloom.mp4` | 1344×768 · 24fps · 6.58s · 871K | 转场母片（第 24 轮起**不再直接播放**） | **avc1**，白场已归一；`ink-spread.png` / `ink-solid.png` 的帧来源，留档 |
| `transition/transition-ink-bloom-silent.mp4` | 1344×768 · 6.58s | mp4v（原始素材） | 仅留档；mp4v Chromium 不解码 |
| `transition/二维平面水墨动画_…07-58-49.mp4` | 1344×768 · 6.58s | mp4v（原始素材） | 仅留档 |
| `transition/二维平面水墨动画_…08-17-49.mp4` | 1344×768 · 4.46s | avc1（原始素材） | `ink-title.mp4` 的源，仅留档 |

> **ink-spread.png 的三个要点**：① 居中基准是**浓芯质心**（alpha≥0.5），不是全图 alpha 质心——
> 花瓣 spike 很淡会把质心拉偏，扩散原点就歪了；② 画布两侧补透明边（1670×834 → 缩至 900×442），
> 保证浓芯恰在图心，scale 才会以视口中心为原点涨开；③ 四边 5% 线性羽化。**不要用镜像补边**——
> 左侧镜像会把半朵花复制一份，小尺度时屏上出现两团墨（本轮实测穿帮，已回退）。
>
> **时间轴（扬 1000ms）**：0–8% 一点显形（opacity 0→1，scale .05 起）→ 8–54% 墨花放大
> scale .05→2.2（contain 下 sprite 高=视口高，2.2 倍时横向半径盖住 16:9 对角线）→ 54% 垫底墨
> 合拢 + `onMid` 切幕 → 54–78% 满屏 100% 浓度停住 → 78–100% 两层一起化开。
> **抑（600ms）**：不扩散，垫底墨 0→.30→0 轻压一下，面板中点显隐。
>
> **两层必须都在 body 级 fixed**（`#ink-spread` z71 / `#ink-solid` z70，挂 `#stage` 外）：
> 舞台 1920×1080 等比缩放，非 16:9 窗口填不满视口。另：body 铺同一张 `paper-bg.png`（cover）、
> `#paper` 背景固定 1920×1080（第 23 轮修的舞台内外接缝，交界差 4.5/255）。
>
> **已废弃**：`#ink-pad` 深墨垫、`#ink-cover` 纸色实垫、`video.ink-vid` 区间播放、
> `transition-rise-1s.mp4` / `transition-sink-1s.mp4` 等自造短片（均已删）。

## 备注

- **目录新增 `ink/` 类目**：规格文档原列 title/ui/brush/paper/seal 五类，泠-20 对局墨素材（墨珠/溅墨）暂归 `ink/`，开发端集成时可并入或保留。
- `paper-bg.png` 生成端将约定 1920×1080 微调为 1920×1072（≈16:9），可平铺/放大补足 2 倍图要求，不再重出。
- 五色映射遵守泠-20：同一深墨贴图 × alpha 出五档（焦 1.0 → 清≈0.25），未按档单独出图。
- 红色令牌未在代码端校准前，印章系素材以 `#B02E23` 为归一目标。
- 全部素材**无文字、无印章图形、无边框**，透明化/抠底/切片/2 倍规整由开发侧后处理完成。

## 生成记录

- 交付画布：`lingmo-ink-assets.miora`（8 项，条目名 = 资产文件名；带水印生成原稿已按用户要求删除，不进交付）。
- 锚点链：宣纸底纹为整套锚点，其余素材均以其为参考派生，纸底质感一致。

## 内置谱音频（2026-11-30 · 泠-97 / 第 25 轮）

| 文件 | 规格 | 用途 | 生成方式 | 对应条目 |
|---|---|---|---|---|
| `songs/jingyesi.mp3` | 64.0s / 单声道 / 44.1kHz / libmp3lame 128kbps / 1001 KB | 内置谱《静夜思》BGM，74 个拍点逐一对齐 `note.t` | `design/gen_jingyesi_audio.py`（numpy 数学合成 + ffmpeg 编码），**零采样素材、免版权、随发行**（泠-87） | 泠-97 |

- **拍点对齐**：`t = 2.0 + i×0.8s`（i = 0..73），末拍 60.4s；谱面末 note `60400ms`、结算点 `60520ms`（末 note + good 120ms）。判级时基恒 `audio.currentTime×1000`（泠-40），**音频时间轴就是谱面 t 轴，音频长度不可单独改**。
- **0–2.0s** 前奏留白（drone 淡入）；**60.4–64.0s** 尾韵淡出。结算 `finish()` 在 60.52s 即 `pause()` 音频，尾韵只为文件自然收尾，不参与判级。
- 音色：五声音阶（C 宫），每汉字一音高、该字全拼 N 颗字母 = N 下轻叩（力度递减），句读一记低磬，句末韵脚（hold 300ms）长衰减 + 低八度；极淡 G2/D3 drone 与低通气声铺底。
- **改谱面 `LETTER_MS` 后必须重跑生成脚本**，否则拍点漂移。脚本运行时经 node 读 `data/poem-jingyesi.js` 拿 notes，**单一真源**，不复制谱面。
- **编码延迟**：mp3 `start = 0.025057s`（LAME encoder delay 25ms < perfect 窗 50ms），落在容差内；浏览器 gapless 解码通常自动补偿。解码抽查 9 个拍点 attack/前缘能量比 最小 2.72 / 平均 5.81，拍点可闻。
- **静音降级解除**：mp3 随包后 `fengya.js:prepareAudio()` 走 READY 分支，`audio-note` 清空、不显示「静音演示」、不弹文件选择框（内置谱玩家零准备）。
- 本脚本与 `design/render_ink_water_transition.py` 同属**离线资产预处理**：不进运行时、不进发布包；运行时零 fetch / 零 Python / 零构建。

### 音频升级加注（泠-150 · 2026-12-04 · 第 58 轮）

> **原文不删、只加注**：上方泠-97 历史段落按当时状态保留。本轮按 `docs/泠墨-v0.2-静夜思音乐生成提示词.md` 规格重新生成并覆盖 `songs/jingyesi.mp3`，拍位口径与版权口径不变。

- **文件**：`songs/jingyesi.mp3` 同名覆盖 —— 64.000s / 单声道 / 44.1kHz / libmp3lame 128kbps / 1000.9 KB，峰值 0.817、削波样本 0。
- **生成脚本**：`Other_docs/离线实验/gen_jingyesi_audio.py`（泠-150 升级版；原 v1 备份 `gen_jingyesi_audio_v1.py`、原音频备份 `jingyesi-v1-original.mp3`，同目录可回退）。同时修复历史 bug：脚本迁移后 `ROOT` 少回退一级、读不到谱面，已改为回退三级。
- **音色升级**：由泠-97「通用 pluck 打天下」改为五层真实分层 —— 古琴主奏（74 颗字母 note，同字组力度递减、韵脚低八度叠加）＋ 箫铺底（4 句各一管 3.2s 长音，第三句抬高八度）＋ 竹笛点睛（第三句「举/望/月」三处高八度短亮音）＋ 石磬句收（4 个句读拍点，泛音比 1:2.76:5.40:8.93）＋ 低弦 drone（G2+D3 贯穿）。
- **卡拍口径**：谱面元数据 `bpm:72` 是近似值，**真实卡拍为精确 800ms = 75 BPM**；音频按 75 走，`t = 2.0 + i×0.8s`（i=0..73）逐颗对齐，谱面 t 轴 / 判定窗 / `LETTER_MS` **零改**。
- **本轮自检**：74 拍 attack/前缘能量比全量 >1（最小 1.37 / p10 2.81 / 中位 4.54 / 最大 12.69）；前奏 RMS 0.021 < 主体 0.135 > 尾韵 0.062；频谱抽查 8 个拍点主峰均落在 C 宫五声音阶 ±5 音分内。

### 音频再升级加注（泠-152 · 2026-12-04 · 第 60 轮）

> 用户反馈数学合成「没韵味」，本轮换**开源 SoundFont 真乐器采样**重制，同名覆盖 `songs/jingyesi.mp3`。泠-150 数学合成路线保留可回退。

- **文件**：`songs/jingyesi.mp3` 同名覆盖 —— 64.000s / 单声道 / 44.1kHz / 128kbps / 峰值 0.827 / 削波 0。
- **生成脚本**：`Other_docs/离线实验/gen_jingyesi_audio_midi.py`；离线工具链在 `Other_docs/离线实验/soundfonts/`（FluidSynth 2.6.3 官方 Windows 二进制 LGPL + TimGM6mb.sf2 GPL 5.7MB + fluidsynth-win.zip），**不进运行时、不进发布包**。
- **音色映射**：Koto→古琴、Shakuhachi→箫、Flute→竹笛、Glockenspiel→石磬、Slow Strings→低弦、Dulcimer→扬琴对位。
- **旋律重编**：同字 N 颗字母拍由机械重复改为「主音(绰上)→主音轻→上邻音→高八度泛音→下邻音→回主音」音型；主音加绰（下半音滑入）+ 吟猱（4.5Hz ±0.12 半音揉弦）；箫气声颤音、竹笛前倚音、石磬句收回响、扬琴句末对位。全部 C 宫五声，装饰音 velocity 低于主音。
- **卡拍口径不变**：`t = 2.0 + i×0.8s`（74 拍，末拍 60.4s），谱面 / 判定 / `LETTER_MS` 零改。
- **本轮自检**：74 拍 attack 比 74/74 全 >1（min 1.09 / 中位 3.56）；判级时基与谱面 t 轴偏差 0。

### 音频三修加注（泠-153 · 2026-12-04 · 第 61 轮）

> 用户反馈「有杂音，琴的音色拉了 / 旋律复杂一点，节奏型不要这么单一」。泠-152 编排备份为 `gen_jingyesi_audio_midi_v1.py` 可回退。

- **文件**：`songs/jingyesi.mp3` 同名覆盖 —— 64.000s / 单声道 / 44.1kHz / 128kbps / 峰值 0.813 / 削波 0。
- **去杂音**：彻底取消通道级 `pitch_bend`。v1 的吟猱/绰注/颤音挂在单一 MIDI 通道，前音未衰减时后音弯音把整条通道拽跑 → 金属摩擦感。韵味全改音符级（五声装饰音 / 力度轮廓 / 时值 / 低八度对答 / 触弦颗粒），8 乐器各占独立通道。
- **换琴音色**：弃 Koto(P107)（中高频 59% / 余韵 0.04，日式筝金属声），改 Nylon Guitar(P24) 主音（中高频≈0 / 余韵 0.19–0.30，近古琴木质散音）+ Dulcimer(P15) 极轻音头颗粒 + P24 低八度散音。
- **节奏型多样化**：20 字按「散/滚/跌宕/轮/泛/顿/连」七型分配，同字字母拍走不同音高、时值、力度与附加层。每拍音头数均值 4.57（v1≈1）。
- **卡拍口径不变**：`t = 2.0 + i×0.8s`（74 拍，末拍 60.4s），谱面 / 判定 / `LETTER_MS` 零改。
- **本轮自检**：频谱 1–3kHz 由 68% 降至 29%、300–1000Hz 由 18% 升至 65%；74 拍 attack 72/74 >1（p10 1.28 / 中位 2.23，未达标两拍为跌宕型刻意弱拍）；判级时基偏差 0。

---

## 目录整理加注（泠-101 · 2026-12-01 · 第 28 轮）

> **原文不删、只加注**：上方各历史表格仍按交付当时的 `assets/` 相对路径书写，那是当时的真实位置；2026-12-01 目录整理后，下列「**未接入运行时**」的源稿 / 备用素材 / 离线脚本已移入 `Other_docs/`，**路径以本注为准**。运行时实际接入的资产（`wash-0*-norm.png`、标题 PNG、转场三件、hover PNG、字体、`songs/jingyesi.mp3`）**全部原地不动**，代码引用零改动。

| 本文原登记路径 | 现位置 | 性质 |
|---|---|---|
| `paper/wash-01.png` / `wash-02.png` / `wash-03.png` | `Other_docs/素材源稿/paper/` | 白场归一化源稿（运行时用 `wash-0*-norm.png`） |
| `ink/ink-bead.png` / `ink/splat-cluster.png` | `Other_docs/素材源稿/ink/` | 泠-20 备用墨系素材，未接入 |
| `brush/brush-dry-white.png` | `Other_docs/素材源稿/brush/` | 同上 |
| `seal/seal-paste.png` | `Other_docs/素材源稿/seal/` | 同上 |
| `title/title-char-ling.svg` / `title-char-mo.svg` | `Other_docs/素材源稿/title/` | 矢量源；泠-98 后运行时改 PNG 直显 |
| `transition/ink-bloom.mp4`、`transition-ink-bloom-silent.mp4`、`二维平面水墨动画_*.mp4` ×2 | `Other_docs/素材源稿/transition/` | 转场母片 / AI 生图原始素材，仅留档 |
| `lingmo-ink-assets.miora`（生成记录） | `Other_docs/素材源稿/lingmo-ink-assets.miora` | AI 生图工程文件 |
| `design/gen_jingyesi_audio.py`、`design/render_ink_water_transition.py` | `Other_docs/离线实验/` | **离线预处理工具，仍可用**；改 `LETTER_MS` 后重跑的路径随之变更 |

- **仍有效**：§「内置谱音频」的 `songs/jingyesi.mp3` 与 `data/poem-jingyesi.js` 拍位同轴关系不变；上文「改 `LETTER_MS` 必须重跑生成脚本」一条**继续成立**，只是脚本路径改为 `Other_docs/离线实验/gen_jingyesi_audio.py`。
- **按泠-66 交开发端**：`data/poem-jingyesi.js` 第 25 行注释仍写 `design/gen_jingyesi_audio.py` 旧路径，属代码文件，设计线不擅自改，留待开发端自行更新。
- **部署**：`Other_docs/` 期末公网部署排除（含旧项目两首商业 mp3 与 `.edgeprof` 浏览器配置缓存），见 `docs/泠墨-工程约束摘要.md` §八 与 `docs/泠墨-v0.2-期末冲刺交接稿.md` 修订六。
- 完整对照、备份位置与回滚见 `Other_docs/README.md`。

## 风雅 UI 界面底图（2026-12-01 · 泠-102 · 第 27 轮）

> 用户 2026-12-01 指令：选关背景 = 书桌画面（笔墨纸砚、模糊）；关卡卡底 = 右起展开竹简卷轴；打谱背景 = 园门宣纸 `paper-bg.png` + 诗文模糊暗化同步层；诗文用内置志莽行书。两张新图均为 AI 生成、**无字**（文字一律代码渲染，守泠-20/69），右下角 AI 水印已离线裁除。

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `ui/fengya-desk-bg.png` | 1920×1167 | 选关幕书桌氛围底图（砚台/毛笔横架笔架 V 形凹口/水盂/印章/纸叠） | `#select-desk` 铺底，叠暖白渐变蒙版降对比；模糊已在生图阶段完成，运行时零 filter | 泠-102 修订二 · 选关背景 |
| `ui/fengya-bamboo-slip.png` | 1536×934 | 关卡卡竹简底图（严格顶视正交平铺、笔直等宽等距、无字、可无缝横滚） | 泠-107 起为**单片竹简母版**：按缝隙检测从它切出 `fengya-bamboo-slip-unit.png` | 泠-102 修订二 · 竹简母版 |
| `ui/fengya-bamboo-tile.png` | 692×640 | 〔泠-107 起退役留档〕选关竹简带无缝平铺条 | 泠-106 曾用于 `#chart-list` 整条平铺背景；泠-107 改一简一列字后不再引用，留作后续展开动画素材备选 | 泠-106 · 已退役 |
| `ui/fengya-bamboo-slip-unit.png` | 56×894 RGBA | 〔泠-108 起退役留档，已移 `Other_docs/素材源稿/ui/`〕单片竹简（6px 羽化啃边） | — | 泠-107 · 已退役 |
| `ui/fengya-bamboo-slip-unit-0.png` … `-3.png` | 各 56×854 RGBA | **4 片不同纹路单片简**（2px 微羽化保住完整简身、上下编绳完整，无字） | 每谱两简：右简=诗名+作者，左简=体·X+藏卷；变体 `vi=(谱序号*2+列序号)%4` 确定性分配；跨简编绳由 `.slip-item::before/::after` 桥接，泠-112 起亦作关卡间空白竹片 | 泠-108 · 一谱两简 |
| `ui/fengya-bamboo-roll.png` | 140×854 RGBA | **卷起端竹简贴图**：顶部同心椭圆=多层竹片卷截面（厚度恒定）、柱身竹纹层缝、两道编绳、左右 3px 羽化，无字无水印 | `.roll-l/.roll-r` 钉在选关可视区两端；入园动画从中央分向两侧、只位移不缩放；拖拽卷筒=手动展卷 | 泠-112 · 卷起端 |

> 2026-12-01 美术兼职线（泠-110）离线程序生成资产，全部固定 seed、零 AI 积分、无字、file:// 直连：

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `ui/settings-panel-paper.png` | 1240×600 RGB | 全屏设置页中央册页宣纸底（毛边+纤维，无字无框） | `#settings-sheet` 背景，园门/风雅两页共用；面板零过渡、显隐藏在墨压峰值帧 | 泠-110 · S1 |
| `ink/note-row-0.png` / `-1.png` / `-2.png` | 各 96×96 RGBA | 三行 note 墨珠：水滴形（左圆头 / 右尖尾） | 泠-140 重制：沿 x 半宽包络「左半圆头 + 右半收尖」，飞动方向朝左；浓墨核居中承托实心白字，飞白只在尾部、避开字区；四边 alpha=0。`.note::before` 按 `data-row` 分流，**绝不覆写 `.note` 本体 transform**；离线脚本 `Other_docs/离线实验/gen_play_visuals.py` | 泠-140 · 水滴墨点（覆盖泠-138 墨团） |
| `ink/note-trail.png` | 160×32 RGBA | note 拖尾：左浓右淡收尖的墨痕（拖在飞行反方向） | 泠-141：加浓（maxA 205 / 旧 138）、加长（160×32 / 旧 128×28）、收锋更慢；挂 `.note::after`（left 68px / 124×26px，旧 52px 插进墨珠身体方向读不出），起点挪到尖尾之后；按归中轨迹切线逐帧倾斜——顶行尾右上、底行尾右下、中行水平，角度由 render 写 CSS 变量 `--trail-rot`（`rotate` 只加在伪元素，本体 transform 不动）；静态贴图跟本体飞、零 filter、句读不挂；离线脚本 `Other_docs/离线实验/gen_play_visuals.py` | 泠-141 · 拖尾顺轨迹倾斜（覆盖泠-140 水平版） |
| `ink/lane-track.png` | 1280×20 RGBA | 打谱中央轨迹线（淡墨横痕） | 泠-138：替换旧 1px 灰线；多尺度噪声笔压、两端收锋、max alpha 84，静态不运动；`#lane-rule` 100% 铺满 | 泠-138 · 打谱视觉 |
| `ink/judge-bead.png` | 64×64 RGBA | 守位墨珠判定点 | 泠-139：替换泠-138 朱砂印花（留脚本注释可回退）；实心浓墨珠 + 外圈一线淡朱砂晕，四边 alpha=0，48px 显示、圆心仍在 x=220 / 轨道中线；CSS `judge-breathe` 2.4s 呼吸只动 transform/opacity，判定几何零改；离线脚本 `Other_docs/离线实验/gen_play_visuals.py` | 泠-139 · 守位墨珠（覆盖泠-138 朱砂印） |
| `ink/ink-drop.png` | 40×40 RGBA | 命中飞墨滴 | 泠-139：小颗不规则墨点、四边 alpha=0；合律命中时 `.fx.drop` 从判定位向右后 ±66° 扇形炸出 9 颗（`.54s` transform/opacity），替掉泠-110 回吸涡旋；离线脚本 `Other_docs/离线实验/gen_play_visuals.py` | 泠-139 · 命中飞墨滴（泠-142 数量 7→9） |
| `ink/hit-burst.png` | 160×160 RGBA | 命中打击墨花 | 泠-142：放射状墨花（中心不规则浓墨核 + 14 道放射墨刺 + 20 颗沿径向拉长的水滴飞溅，非规则圆点），四边 alpha=0；合律命中时 `.fx.burst` 在判定位绽放（scale .22→1.55 + rotate + 淡出，`.46s`）；同步 `#judge-line.is-struck` 伪元素受击脉冲（只动 transform/opacity，不占本体 breathe）；离线脚本 `Other_docs/离线实验/gen_play_visuals.py` | 泠-142 · 打击效果重做 |
| `ink/ui-ink-wash.png` / `ui-ink-wash-v.png` | 512×96 / 96×512 RGBA | UI 文字浅墨底衬（横 / 竖） | 泠-142：一笔连贯的淡墨横刷痕（两端收锋、中段宽厚、横向飞白、边缘毛糙，maxA 66 不压字），四边 alpha=0；竖版为横版 ROTATE_90。园门/风雅按钮、tab、设置标签、标题走 `background-image` 垫底——inline 文字按自身宽度、block 标题用固定像素宽刷痕，不铺满整行盖滑杆（泠-142 二改）；竖排菜单用竖版。纯静态零运动、零伪元素冲突；离线脚本 `Other_docs/离线实验/gen_play_visuals.py` | 泠-142 · UI 字下浅墨底 |
| `ink/splat-back.png` | 512×512 RGBA | 失律溅墨粒子源（主点+向右下抛洒的卫星碎点） | `.fx.splash` 背景，锚点墨珠判定点（220,0）；只随演出层位移 | 泠-110 · F3 |
| `ink/sip-swirl.png` | 256×256 RGBA | 合律回吸涡旋小图（朱色径向扭曲纹） | `.fx.sip` 背景，向墨珠收拢 | 泠-110 · F4 |
| `seal/fengya-seal-grain.png` | 512×512 RGBA | 朱红印泥颗粒肌理（无字） | `#result-seal` 背景叠印面，`data-se` 仍控字色；crash 时隐去 | 泠-110 · F1 |

> **离线预处理**：两张原图经 Pillow 裁掉底部 90px（去 AI 水印）、降饱和/调明度——书桌降饱和 .58/降亮 .72/对比 .92，竹简降饱和 .42/提亮 1.34/对比 .86 并混 20% 宣纸色 `(245,240,230)`。运行时只读 PNG 直显，零像素读取、零 fetch。
> **修订二返工注（2026-12-01）**：书桌初稿毛笔斜搭笔架旁、竹简初稿带透视厚度，用户退回。两轮图生图（保真 0.85/0.6）改不动毛笔姿态——图生图受原图构图约束；改**纯文生图**写死细节后两图一次到位。仅替换同名 PNG，`fengya.html`/`fengya.js` 接入层零改动。竹简几何要求：**除末端外全部正俯视平铺**（关卡文字才好渲染），仅末端可微微卷起。
> **复用**：打谱 / 结算纸面继续用 `paper/paper-bg.png`（本轮起 `fengya.html #paper` 由 CSS 径向渐变改为该贴图，与园门同款）；诗文字体 = `fonts/ZhiMangXing-Regular.ttf`（`--font-brush`，已在册），无新增字体文件。
> **多套字体 / 名家碑帖套用**：用户提出「多弄几套传统书法字体换着用、有名家碑文可直接套用更好」——本轮未做，属字体系统扩展，另立条目评估（版权字体需 OFL、碑帖集字需逐字校准，非本批 UI 底图范围）。

## 开发线指向注（泠-104 · 第 31 轮 · 2026-12-01）

- **本轮无新增 / 无替换美术资产**：泠-104 改的是 `config.finals.lanes` 数值、`data/keyrows.js` 曲线函数、`fengya.js:render()` 运动、`fengya.html` 结算印章单字字色——纯代码与 CSS 逻辑，manifest 表格不加行。
- **给美术端的接口契约**：`docs/泠墨-v0.2-风雅三行位置接口约定.md`（泠-104 修订版，§3.4 前奏约束 / §3.6 结算印章 / §3.7 三轮口径对照表）。数值真源 `engine/config.js` 的 `finals.lanes`：`gapPx:440 / spawnX:1920 / curve:'parabola' / rows` 三行；`Lingmo.Fengya.lanes` 只读暴露 `spawnX / curve`。
- **美术端仍须遵守**：**不得覆写 `.note` 的 `transform`**（开发端写入用于抛物线 / 滚摆线归中）；三行差异化贴图用 `data-row="0|1|2|-1"` 属性选择器；note 恒 `opacity:1`（靠 `#stage overflow:hidden` 从屏幕外裁切飞入，**不要再叠渐显动画**，否则与单重运动铁律冲突）；结算印 `#result-seal` 只刻单字，成色由 `data-se="金|黑|红"` 走 `--gold / --jiao / --seal` 字色，**不生成含「下红」两字的印章贴图**。
- **贴图 / 质感 / 打击视效仍归美术端**（泠-100 用户指令，范围以最新为准）。

## 选关竹简带返工（泠-108 · 2026-12-01 · 第 32 轮 · 接盘方实装）

> 按 `docs/泠墨-v0.2-选关竹简带返工交接稿.md` 实装，资产走离线程序生成（零积分），脚本 `Other_docs/离线实验/gen_bamboo_slip_units.py`（不进运行时/发布包）。

- **资产**：4 片 56×854 RGBA 单片简按母版实测 face 坐标 `(218,274) (355,411) (490,546) (629,685)` 裁切，y=30–884 保双编绳、2px 微羽化（泠-107 的 6px 啃边作废）；旧单张 unit 移源稿留档，tile 仍退役。
- **排版**：一谱两简（`fengya.js buildSelect()`），右简诗名+作者堆叠、左简体·X+藏卷；`.slip-item` 改 `row-reverse` 与竹简带右起方向一致；变体确定性分配。
- **卷端**：木轴/轴头全删，`.slip-end` 改竹纹圆柱（柱面明暗+层缝+落影）+ 余纸渐隐，`margin-right:-110px` 抵消 gap 使卷筒紧贴。
- **展开动画**：入园播一次（方案 A 卷筒揭示）——`#chart-list` clip-path 1400ms + 卷筒芯 translateX/scaleX 同步；任意键/点击跳过；对局返回不重播；`prefers-reduced-motion` 降级。
- **自检**：`node --check` 过；DOM 断言木轴 0 引用、四变体类齐、卷筒芯/展开类在；headless 三态截图（终态贴合/编绳贯通、早期帧揭示生效）通过。

## 选关竹简带三次返工（泠-112 · 2026-12-01 · 第 34 轮 · 接盘方实装）

> 用户打回泠-111 三条：入场要从中间徐徐展开且必须有卷起端贴图（厚度恒定）、关卡不该横空隔开、要有手动展开。资产仍走离线程序生成，零 AI 积分。脚本 `Other_docs/离线实验/gen_bamboo_roll.py`（不进运行时/发布包）。

- **新资产**：`ui/fengya-bamboo-roll.png`（140×854 RGBA）——从单片简取竹色重建卷筒，顶部同心椭圆=多层竹片截面、柱身层缝、两道编绳、3px 羽化；无字、无水印。
- **连续带**：`#chart-list` gap 110→0、`.slip-item` padding 9→2px、列间距 10→2px；关卡之间由 `appendCell()` 插两片空白 `.s-blank`（复用四纹路单元），不横空露桌面；编绳伪元素跨空白片贯通。
- **从中间展开**：两卷筒初始重叠画面中央，3.6s 缓缓分向两端（`roll-left/right` 只位移）；竹简以中缝为界逐片 `scaleX(.02→1)` 展开，错峰 `--d` 由 `buildSelect()` 按下标算（步长 80ms），右半 origin 左缘、左半 origin 右缘。废弃 clip-path 与卷径缩放；任意键/点击跳过、超时 3800ms。
- **手动展卷**：两卷筒 `mousedown` + `mousemove` 拖动映射为 `host.scrollLeft`（`_rollDragged` 只绑一次）；滚轮横滚保留。卷筒固定可视区两端、厚度不变。
- **自检**：`node --check` 过；headless 终态（静夜思完整不被卷筒遮挡、两端卷筒贴图、连续带+空白片分隔）与负延迟中间帧（卷筒自中央分向两侧）通过；临时验证副本已删。

## 水墨竹简与卷筒帧差分（泠-122 · 2026-12-01 · 接盘方实装）

> 用户裁决「竹简和卷筒都做成水墨画风格的」「拖动时竹筒要有滚动感，必须做不同帧的差分的竹筒」。水墨质感走 AI 生图（2 张母版，约 15–20 积分）；几何（等宽/编绳位置/无缝/帧相位）全部离线脚本兜底。脚本 `Other_docs/离线实验/gen_ink_bamboo.py`（不进运行时/发布包）。

- **AI 母版**（源稿留档 `Other_docs/素材源稿/ui/`）：
  - `中国传统水墨写意画风格_四根古代竹简并排的俯视图_正上方垂直_2026-12-01T14-10-52.png`（1024×1536）——四片等宽竹简俯视、水墨皴擦飞白、上下麻绳编绳、无字无水印。
  - `中国传统水墨写意画风格_一个竖立的古代竹筒卷轴_由许多细长竹_2026-12-01T14-16-50.png`（1024×1536）——竹片端头围成的卷口、水墨柱身、两道麻绳、无字无水印。
  - 另一次卷筒尝试（`...一卷刚刚卷起的古代竹简...`）端面画成木桩年轮，判废未采用。
- **竹简单元**：`ui/fengya-bamboo-slip-unit-{0,1,2,3}.png` 同名替换——从母版 4 片竹身 x=(266,365)(396,492)(524,626)(655,756)、y=125..1380 裁出 56×854 RGBA，2px 羽化；编绳随贴图落 4.0%/97.2%，自带水墨麻绳。CSS v0..v3 引用零改。
- **卷筒帧差分**：`ui/fengya-bamboo-roll-sheet.png`（2160×854 RGBA = 12 帧×180px）为运行时贴图；`ui/fengya-bamboo-roll-f00..f11.png` 为单帧留档。帧 = 柱身纹理循环平移（周期 30px，每帧 2.5px，4 帧转过一片）+ 端面 ±2% 明暗流动（仅 alpha>8 像素，防白块）；端面轮廓/编绳跨帧稳定。旧程序贴图 `fengya-bamboo-roll.png` 移 `Other_docs/素材源稿/ui/fengya-bamboo-roll-program.png`。
- **接入**：`.roll` 宽 140→180px、背景改 sheet `2160px 100%`；`syncRollFrame()` 按 `|scrollLeft|/44 mod 12` 切帧、只在帧号变化时写 `backgroundPosition`（rAF 合并后调用，拖拽/滚轮共用）。单图一次解码、切帧零请求无闪烁。
- **自检**：`node --check` 过；headless 终态确认水墨质感/字可读/编绳单道无双绳/单卷筒/无滚动条；3 帧截图对比确认柱身纹理随帧明显移动、端面与编绳稳定、无白块无撕裂。判级/拍位/谱面/音频/关卡级校准零改。

## 卷筒平视角度重建（泠-124 · 2026-12-01 · 接盘方实装）

> 用户裁决「卷筒角度不对 / 开场动画不做 / 拖不动还高频闪」。本轮零新资产文件（同名替换 12 帧 + sheet），零 AI 积分。脚本 `Other_docs/离线实验/gen_ink_bamboo.py` 更新。

- **角度修正**：弃用 AI 俯视筒口母版（端面可见内壁格子，与竹简带正交平视冲突）——仍留档 `Other_docs/素材源稿/ui/`。新卷筒从竹简母版 4 片竹身各取 60px 顺序拼成 240px 循环带（不镜像、不单片重复），端面改**平视窄扁带**（扁椭圆 + 细竖线 + 下缘淡墨），编绳取同源水墨绳段固定。正交无透视。
- **帧差分保留**：12 帧 ×180×854，周期 240px / 每帧 20px，f11→f00 首尾同源无缝；拼 2160×854 sprite sheet，接口（`syncRollFrame` 按位移切帧）零改。

## 设置页朱笔标记与落墨（泠-125 · 2026-12-01 · 美术/开发兼职线）

> 用户裁决「标志状态红线改成水墨风贴图红线（毛笔画质感、有飞白），不要突兀出现/消失，从上往下擦除/出现」「设置转场改简单飞出飞入（向上滚动），转场稳定后滴 2~3 滴浓墨」。零 AI 积分，全程序合成。脚本 `Other_docs/离线实验/gen_seal_stroke_and_drops.py`（离线预处理，不进运行时/发布包）。

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `seal/active-stroke.png` | 48×160 RGBA | 分区 tab 激活标记的朱笔竖划 | 归档枯笔 `brush-dry-white.png` 旋 90° 做浓淡，`seal-paste.png` 取印泥朱色，顺笔锋飞白；CSS `clip-path` 上→下擦除/擦掉，不用 mask | 泠-125 · 朱笔标记 |
| `ink/drop-falling.png` | 64×88 RGBA | 下落中的浓墨滴（含两颗碎墨） | 上细下圆墨珠形，纯 `transform: translateY` 落下 | 泠-125 · 墨滴 |
| `ink/drop-blot.png` | 96×44 RGBA | 墨滴落纸后的墨渍 | 不规则扁墨斑 + 碎点，只动 opacity | 泠-125 · 墨滴落点（泠-127 整页演出回退后留档） |
| `ink/ink-bloom.png` | 96×96 RGBA | 设置子页晕墨兜底图 | 泠-131 = `ink-bloom-0.png` 副本，兼容旧单张引用；运行时实际按索引读 6 张异形图 | 泠-131 · 兜底 |
| `ink/ink-bloom-{0..5}.png` | 6 × 96×96 RGBA | 设置内部子页落定后的浓墨晕开（形状随机池） | 泠-131：6 张形态各异的墨团——随机频率正弦扰动 + 随机溅点数 + 随机旋转；三层叠加（中心浓 / 中扩散 / 外淡晕），无白洞。每次切页由 `index.js:seedBlooms()` 随机抽 2~4 摊，各摊独立选贴图 / 右上区分槽随机落点 / 尺寸 60~84px / 错峰随机。`scale(.4→1)` + opacity 晕开，常驻不消散；离线脚本 `Other_docs/离线实验/gen_ink_bloom.py` | 泠-131 · 子页晕墨随机化（覆盖泠-130 单张版） |
| `ink/slider-track.png` | 640×24 RGBA | 淡墨横痕（旧轨道底纹，留档） | 泠-132 曾作未填充段底纹；**泠-134 起运行时不再引用**——未调段改由纸色渐变擦除，整条笔触只保留浓墨版；泠-137 与浓墨版同步重制但仅留档可回退。离线脚本 `Other_docs/离线实验/gen_slider_ink.py` | 泠-137 · 留档 |
| `ink/slider-track-ink.png` | 640×24 RGBA | 操作杆整条毛笔横痕（浓墨） | 泠-137 重制贴图：多尺度噪声笔压（低频走势 + 中频提按 + 微纤维抖动）、边缘微毛糙、纺锤形飞白、两端自然收锋，替换泠-132 单正弦细线 + 直刮痕（僵硬）。CSS 仍按泠-134：整条 `100% 100%` 原尺寸铺底、不按 `--pct` 裁宽；未调段由纸色渐变擦成半透明；离线脚本 `Other_docs/离线实验/gen_slider_ink.py` | 泠-137 · 擦除式操作杆贴图重制（覆盖泠-132 观感） |
| `ink/slider-bead.png` | 48×48 RGBA | 操作杆指头：不规则墨珠 | 泠-137 重制：角度周期噪声轮廓 + 羽化边缘 + 4 颗克制溅点，替换泠-132 的 `sin(4a)/sin(9a)` 谐波多边形（像八角星）；30×30 显示，hover/active 只加墨晕 `box-shadow` 不换色 | 泠-137 · 水墨操作杆贴图重制 |

> **〔泠-127 修订〕** 用户澄清「转场指的是设置内部子目录」：泠-125 的整页向上飞入 / 3 滴下落墨已回退（`drop-falling.png` / `drop-blot.png` 留档不删），飞出飞入与 3 摊晕墨改挂在园门 `#settings-body .set-page` / `.set-drops`；风雅选关页只有一栏、无子目录切换，故不挂演出。朱笔 `active-stroke.png` 保留，顺序改为旧笔擦除完毕才让新笔擦开。

## 卷筒去遗留 / 24 帧 / 右缘延伸（泠-126 · 2026-12-01 · 接盘方实装）

> 用户截图六点反馈：「顶部这个是啥遗留的 / 露出来一节 / 卷筒动画帧数低（滚速没问题，多插几帧）/ 拖动方向反逻辑 / 滚轮还是无法拖动 / 右侧应该能延伸到屏幕外而不是被吞噬消失」。零新 AI 生图、零积分；离线脚本 `Other_docs/离线实验/gen_ink_bamboo.py` 重生成同名资产。

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `ui/fengya-bamboo-roll-sheet.png` | 4320×854 RGBA = 24×180 | 运行时卷筒 sprite sheet（同名替换 2160×854） | `background-size: 4320px 100%`；`ROLL_FRAMES=24`、`ROLL_STRIDE=22`，一周期 528px 与旧版相同（滚速不变） | 泠-126 · 帧数 |
| `ui/fengya-bamboo-roll-f00..f23.png` | 各 180×854 RGBA | 单帧留档（f00..f11 同名替换，新增 f12..f23） | 4 片竹身各 60px 顺序拼 240px 循环带，24 帧每帧 10px；编绳落 34px / 830px 与 `.s-col` 同位 | 泠-126 · 帧数 |
| `ui/fengya-bamboo-slip-unit-{0..3}.png` | 各 56×854 RGBA | 竹简单元（同名重生成，尺寸/命名零改） | 同批母版重裁，CSS v0..v3 引用零改；`.slip-tail` 复用 unit-1 做屏外续接段 | 泠-126 · 右缘 |

- **顶部遗留 = 代码端面**：泠-124 画的「平视窄扁带」在截图里像旧轴帽黄条。本轮删除 `end` 椭圆与细竖线，卷筒顶部直接由竹纹柱身收口，不再画任何端面/轴帽。
- **左缘「露出来一节」= 3px 半透明羽化**：旧帧左侧 3 列 alpha=63 把书桌底图透出，形成灰色半截。本轮左缘改全不透明 + 1px 淡墨收边；右缘保留 2px 羽化贴住竹简带。
- **右缘延伸**：`.select-body` 从 `width:1560px` 改 `right:-240px`；`#chart-list` 右 padding 150→0；`buildSelect()` 首子元素 `.slip-tail`（240px）占屏外，使第一片竹简右缘正好切在舞台右缘，不再提前断开留白。
- **自检**：`node --check` 过；f00 左缘 alpha 全 255、sheet 4320×854；headless DOM 探针实测首片右缘 − 舞台右缘 = 0、屏外段左缘 − 舞台右缘 = 0；拖右 300px → `scrollLeft=-300` 且内容跟手右移 198px（缩放后）；滚轮绑 `.scroll-wrap` 后卷筒上/列表上均生效，且改相对累加避免把已拖位置弹回；终态截图确认无黄条、无漏边、右端切出屏幕。判级/拍位/谱面/音频/设置页零改。

## 编绳独立覆盖层 / 竹简左边界（泠-128 · 2026-12-01 · 接盘方实装）

> 用户纠正三点：①卷筒线偷懒不动，做图层压上面；②左缘露出的是**竹简**不是桌子，边界应在卷筒中央；③卷筒线与竹简线没对齐。零 AI 积分，离线脚本 `Other_docs/离线实验/gen_ink_bamboo.py` 更新。

| 文件 | 实际尺寸 | 用途 | 接入要点 | 对应条目 |
|---|---|---|---|---|
| `ui/fengya-bamboo-roll-sheet.png` | 4320×854 RGBA（同名替换） | 卷筒 24 帧 sprite sheet | **帧内编绳删除**，只留竹纹柱身；端面/轴帽仍无 | 泠-128 · 绳出帧 |
| `ui/fengya-bamboo-rope-strip.png` | 240×20 RGBA（新增） | 独立编绳条，供 DOM 覆盖层 | 母版上绳 y158..196 取 4 片中心带顺序拼接，横向可无缝 repeat-x；上下 3px 羽化 | 泠-128 · 覆盖层 |

- **覆盖层**：`#scroll-wrap` 内新增 `.rope-overlay`（z9，压住卷筒 z8 与竹简），两条 `i` 线纵坐标按竹简贴图实测定死——上绳 **41.5px**、下绳 **638px**（scroll-wrap 内）；`.slip-item::before/::after`、`.slip-gap::before/::after`、`.slip-tail::before/::after` 全部删除，杜绝两层错位。
- **跟着动**：`syncRollFrame()` 同一帧号写 `--rope-x = -f*10px`，覆盖层 `background-position` 随之平移；拖右 300px 实测 `--rope-x` 与 `backgroundPositionX` 均 0→-130px，绳随卷筒转而不是静止。
- **左边界**：`#chart-list` 左 padding 0→**90px**（卷筒半宽），滚到最左时最后一片竹简左缘与卷筒中央严格同位（探针实测两者缩放后均 59px）。
- **自检**：`node --check` 过、dev 冒烟 74 项全绿；截图确认上下绳贯通对齐、卷筒左缘不再被竹简顶住；判级/拍位/谱面/音频/设置页零改。

### 泠-129 · 竹简单元去自带旧绳（同名替换）

- `fengya-bamboo-slip-unit-{0..3}.png`（56×854 RGBA）同名重生成：母版横穿的两道静止编绳已从贴图擦除（上单元 y17..54、下 y816..846，取紧邻竹纹纵向拉伸 + 4px 羽化），避免与 `.rope-overlay` 覆盖层随帧转动的绳叠成双线。
- 卷筒 24 帧 / sheet（4320×854）与 `fengya-bamboo-rope-strip.png`（240×20）零改动；HTML/CSS/JS 接入层零改动。
- 判据：放大截图修复前上绳两条平行线、修复后仅一条带结绳；dev 冒烟 74 项全绿。

### 泠-133 · 编绳两套各归其主（同名替换，覆盖泠-129）

- `fengya-bamboo-slip-unit-{0..3}.png`（56×854 RGBA）同名重生成：**恢复**母版裁片自带的编绳（撤销泠-129 的 `_erase_rope` 擦除）——竹简的绳随竹简带平移，方向与竹简一致、色与竹片一致。
- `fengya-bamboo-roll-f00..f23.png` + `fengya-bamboo-roll-sheet.png`（4320×854）同名重生成：卷筒的编绳重新烤进每帧，与柱身**同相位取窗**（随 shift 横移、随卷筒反向转），并按柱面受光 `shade` 压暗——与竹简绳颜色区分。绳位实测对齐 y=53 / 830。
- `fengya-bamboo-rope-strip.png`（240×20）退役留档：泠-128 的统一覆盖层已删，本资产不再被引用，可忽略。
- 判据：卷筒绳对比度 31/36、竹简绳 61/36（各自成对、色深不同）；卷筒 f00 vs f12 帧间均差 15.84 证明绳随帧动；dev 冒烟 74 全绿。零生图零积分。

### 泠-143 · 守位墨珠改液态流动珠（24 帧 sprite）

- `ink/judge-bead-sheet.png`（2304×96 RGBA = 24×96px）：深墨蓝液态球——多尺度 fbm 漩涡墨纹 + 冷青边缘光 + 左上镜面高光 + 3 处弧形反光；24 帧 `sin/cos(2πf/24)` 圆相位、f23→f0 无缝，四角 alpha=0。#judge-line 按 `1152px 48px` 铺、`judge-flow 2.4s steps(24)` 只改 background-position；圆心/48px 显示/JUDGE_X=220 零改，`judge-breathe` 呼吸与泠-142 受击独立。
- `ink/judge-bead.png`（64×64）保留不覆盖，可回退旧实心墨珠。
- 判据：f00-vs-f12 均差 12.64（逐帧流动）；dev 74 全绿。离线脚本 `Other_docs/离线实验/gen_judge_bead_flow.py`（纯程序、零 AI 积分）。

### 泠-147 · 守位墨珠改 3D 液态墨球 + 放大（覆盖泠-143）

- `ink/judge-bead-sheet.png`（4608×192 RGBA = 24×192px）同名重生成：三维 value noise 墨纹长在球面上、绕 Y 轴整周旋转（θ=2πf/24，f23→f0 无缝），纹理随球自转并在球缘自然压缩；固定屏幕空间左上主光 + 右下弱补光，球面明暗交界 + 镜面高光 + 宽柔光晕 + 冷青菲涅尔边光 + 随球转动的两道环境反光带 + 底部厚玻璃内反射；四边 alpha=0、留白 ≥9px。显示 96px（旧 48px 的 2 倍、2× 超采样），#judge-line 按 `2304px 96px` 铺、`judge-flow 2.4s steps(24)` 只改 background-position；圆心 / x=220 / JUDGE_X=220 判定几何零改，待机呼吸与泠-142 受击独立。
- `ink/judge-bead.png`（64×64）继续保留不覆盖，可回退旧实心墨珠；泠-143 的抽帧留档同名覆盖为 3D 版。
- 判据：f00-vs-f12 RGB 均差 17.42（球面纹理逐帧自转）；CDP 实测 computed `2304px 96px` / `judge-breathe, judge-flow` / 圆心屏幕坐标 x=320（舞台 x=220），截图确认球体完整不裁切、有体积高光与冷青边光；dev 冒烟 74 全绿。离线脚本 `Other_docs/离线实验/gen_judge_bead_flow.py`（纯程序、零 AI 积分）。

### 泠-148 · 守位墨珠改用户录屏真实液态珠（覆盖泠-147）

- `ink/judge-bead-sheet.png`（7680×160 RGBA = 48×160px）同名重生成：取用户录屏 2.4–4.0s 单颗完整水珠逐帧改墨——Rec.709 亮度去蓝、CLAHE 提暗部墨纹、墨色三段重映射（墨黑→墨灰→银白高光）、形态学闭运算+最大轮廓填充保住墨核；48 帧 ping-pong（正放 24 + 倒放 24，f47=f0 无缝），四边 alpha=0。#judge-line 按 `4608px 96px` 铺、`judge-flow 4.8s steps(48)` 只改 background-position；显示 96px / 圆心 / x=220 / JUDGE_X=220 判定几何零改。
- 判据：全图蓝色像素 0/662568；f00-vs-f12 均差 19.65；dev 冒烟 86 全绿。离线脚本 `Other_docs/离线实验/gen_judge_bead_from_video.py`（用户自备录屏，版权用户自理，零 AI 积分）。泠-147 程序化蓝球脚本 `gen_judge_bead_flow.py` 留档可回退。

### 泠-151 · 三页 UI 结构与按钮质感（零资产新增）

- 本轮不新增 / 不修改任何资产文件。`hover-biyan.png`（飞白笔砚引子）继续留档不接入（泠-92 飞白未启不参与 hover）；`hover-jiandu.png`（风雅竹简引子）维持现状；印章 / 滑杆墨珠 / ui-ink-wash 底纹全部零改。
- 按钮质感走纯 CSS：`--seal`（rgb 176,46,35）作 hover 扫线与焦点环色，风雅 / 飞白 `.btn` 生效、园门 `.set-tab` 保留泠-144 本字底图加深，二者并存不冲突。dev 冒烟 86 全绿。回退备份见 `D:/虚拟桌面/项目/AIE_1101/_lingmo_UI优化前备份_2026-12-04/`。

### 泠-156 · hover 墨底纠正（零资产新增）

- 复用现有 `ink/ui-ink-wash.png`（512×96 RGBA，maxA66 淡墨刷痕），三页四处按钮 hover 的 `::before` 由 `rgba(38,34,28,.9)` / `var(--jiao)` 实心黑块改为该贴图 `center center / 100% 56% no-repeat` + opacity 0→1；字不翻白。泠-151 朱砂扫线、泠-144 设置 tab 底图加深、泠-155 透明外框并存不冲突。dev 冒烟 86 全绿。

### 泠-158 · 静夜思配乐接手重做（换当前音频）

- `songs/jingyesi.mp3` 同名覆盖为 v2「可哼唱四句歌」版：FluidR3_GM.sf2（148MB，离线专用不随发行）六声部——Nylon Guitar 主旋律 / 箫 / 竹笛 / Harp 分解音 / Slow Strings 铺底 / 低八度散音；真写曲式 A→A1→B→C，石磬句读全删、零弯音。64.000s / mono / 44.1kHz / 128kbps / 峰值 0.747 / 削波 0。
- v153 音频备份 `Other_docs/离线实验/jingyesi-v153-before-v2.mp3` 可一键回退；生成脚本 `gen_jingyesi_audio_v2.py`（node 真源读谱、谱面零改）。

### 泠-160 · 静夜思古琴余韵修复（换当前音频，覆盖泠-158）

- `songs/jingyesi.mp3` 同名覆盖为 v2 余韵修复版：主音时值 0.76→1.80s 跨拍衰减 + 长尾混响（room0.86/damp0.18/level0.92）+ 每声部双物理通道轮转（同音高相邻音不被后一个 noteoff 掐断）。「拍前余韵/拍后新音」能量比中位 0.079→0.258；64.000s / mono / 44.1kHz / 128kbps / 峰值 0.745 / 削波 0。旋律 / 曲式 / 音色库 / 石磬句读删减 / 零弯音全部未动。
- 泠-158 版留档 `Other_docs/离线实验/gen_jingyesi_audio_v158.py` + `jingyesi-v158-before-v159.mp3`（文件名沿用生成时戳，实为泠-158 版）；v153 备份 `jingyesi-v153-before-v2.mp3` 仍在，均可回退。

### 泠-161 · 风雅 note 去尖头 + 判定珠反馈强化

- `ink/note-row-{0,1,2}.png`（96×96）同名重生成（离线脚本 `Other_docs/离线实验/fix_note_sharp_head.py`，纯 alpha 处理零积分）：抹掉左侧 x=0..14 的水平细墨线（飞行前方那个「尖尖的头」），水滴形状 / RGB 零改，>40 alpha 的最小 x 从 0→14。
- 判定反馈：`#judge-line` 命中 `is-struck` 墨晕 scale 2.1→2.5、加峰值帧；新增 `is-missed` 朱砂涟漪（rgba(176,46,35,.62)，.55s）；`.fx.burst` 用 `ink/hit-burst.png` 132→168px、峰值 opacity 1。全部只动 transform/opacity，判定几何与拍位零改。dev 冒烟 86 全绿。备份 `_lingmo_note与反馈修复前备份_2026-12-04_2012/`。

### 泠-162 · 静夜思配乐节奏织体 + 爆音压降（换当前音频，覆盖泠-160）

- `songs/jingyesi.mp3` 同名覆盖：新增 CH_STRUM 扫弦声部（P24，力度 18–30），四型轮换（三连音扫弦 / 八分对答 / 十六分碎拨 / 长音留白）+ 第三句读前十六分上行铺垫；渲染改用 FluidSynth 官方 `midi2audio` 离线路径 + 波形兜底修复，编码后硬切跳变 0.482→0.165。旋律 / 曲式 / 音高 / 74 拍 t 轴 / 石磬删减 / 零弯音全未动。64.000s / mono / 44.1kHz / 128kbps / 峰值 0.779 / 削波 0 / 主体 RMS 0.0299。
- 泠-160 版留档 `Other_docs/离线实验/gen_jingyesi_audio_v160.py` + `jingyesi-v160-before-v161.mp3`（文件名沿用生成时戳，实为泠-160 版）；v158 / v153 备份仍在，均可回退。

### 泠-163 · 静夜思配乐推倒重做（换当前音频，覆盖泠-162）

- `songs/jingyesi.mp3` 同名覆盖为「动机繁衍的完整歌」版（音乐创作专业线重新作曲）：三动机 m 望月/n 叹息/m′五度跳贯穿四句；四句落音 A3→C4→G4→A3（羽宫徵羽）首尾闭环，唯一 E5 顶点在 B 段「望」；每字按拼音字母数铺 2–6 拍连奏乐句，70 字母音+4 呼吸句读=74 拍严格对齐谱面。配器：箫 Shakuhachi(P77) 主奏贯穿 / 竹笛 B 段高八度轻叠 / 古琴应和 / Slow Strings(P58) 五声和声 / Harp 疏琶音 / 低力度扫弦。零弯音、无鼓、句读留白。64.000s / mono / 44.1kHz / 128kbps / 峰值 0.780 / 削波 0 / 主体 RMS 0.0487。谱面/判定/config 零改。
- 泠-162 版留档 `Other_docs/离线实验/gen_jingyesi_audio_v162.py` + `jingyesi-v162-before-v163.mp3`；v160 / v158 / v153 备份仍在，均可回退。

### 泠-167 · 静夜思配乐第三次重写（换当前音频，覆盖泠-163）

- `songs/jingyesi.mp3` 同名覆盖为「字少腔多」版：主旋律从 70 音改为约 30 个骨干长音（一字一长音拖腔，句末/高潮字加下行花腔），借公共领域经典手法（C-E-G 动机同头再现 / 波浪线+戏曲拖腔 / 鱼咬尾 / 起承转合 / 羽宫徵羽），非照搬现成旋律。打字反馈解耦为 70 颗极轻竖琴低八度颗粒；删十六分碎拨，扫弦仅 B 段极轻点缀。箫长音主奏 / 竹笛 B 段顶点轻叠 / Slow Strings 五声和声。实测相邻 0.4s 音高相同 75.3%（拖腔成段）。64.000s / mono / 44.1kHz / 128kbps / 峰值 0.786 / 削波 0。谱面/判定/config 零改。
- 泠-163 版留档 `Other_docs/离线实验/gen_jingyesi_audio_v163.py` + `jingyesi-v163-before-v164.mp3`（文件名沿用生成时戳，实为泠-163 版）；v162 / v160 / v158 / v153 备份仍在，均可回退。

### 泠-168 · 五页 UI 体检（零资产新增）

- 本轮不新增 / 不修改任何资产文件。三个主页面（园门 / 风雅 / 飞白）经前几轮已到位，零改。`ink/ui-ink-wash.png`（512×96 maxA66 淡墨刷痕）在推敲 / 研墨两编辑器复用为按钮 hover 贴图墨底（替代原纯色朱砂淡底），零新增引用资产。dev 冒烟 110 全绿。回退备份 `_lingmo_UI五页体检前备份_2026-12-06/`。

### 泠-171 · 静夜思配乐四句带呼吸版（换当前音频，覆盖泠-167）

- `songs/jingyesi.mp3` 同名覆盖为 **74.400s / 75 BPM** 版：前奏 4 拍纯静默（0–3.2s）→ 74 颗 note（首 3200 / 末 68800，字母 800ms、句后 3200ms）→ 三处句间 3 拍静默（20.8–24.0 / 38.4–41.6 / 54.4–57.6s）→ 尾奏 68.8–74.4s。四句各用不同节奏型 + 装饰音 + 空拍；全删旧竖琴短颗粒（用户听到的 4/11/19/28s「打击声」）；命令行进程隔离渲染（每 10 音一个 FluidSynth CLI 子进程），绕开 Python 绑定 MIDI player 的堆损坏。实测 mono / 44.1kHz / 128kbps / 峰值 0.6841 / 削波 0 / 跳变 0.0952 / 句间 RMS 0.0166/0.0182/0.0504 ≪ 主体 0.1186。
- 配套工程改动：`data/poem-jingyesi.js`（`bpm:72→75`、拍位重排，字段结构不变）、`fengya.js`（`finish('clear')` 停音时机放开，尾奏播完）、`dev.html`（新拍位断言，冒烟 110/110 全绿）。判定窗与 `engine/` 判定层零改。
- 回退：泠-167 版留档 `Other_docs/离线实验/gen_jingyesi_audio_v167.py` + `jingyesi-v167-before-v171.mp3`；v163 / v162 / v160 / v158 / v153 备份仍在，均可一键回退。

### 泠-176 · 静夜思配乐换外部 CC0 成曲（当前在用；泠-171 自生成版留档不删）

- **当前 `songs/jingyesi.mp3` 来源**：《Midnight Whispers》— 作者 **outer123**，原作页 https://opengameart.org/content/midnight-whispers ，许可 **CC0 1.0 Universal**（公有领域贡献，可商用 / 可修改 / 免署名；许可文本 https://creativecommons.org/publicdomain/zero/1.0/ ）。取直接下载镜像 `https://raw.githubusercontent.com/zuujis-cc0/opengameart-music-20/main/midnight-whispers/midnight_whispers.mp3`（镜像说明 https://github.com/zuujis-cc0/opengameart-music-20 ，其 README 明示库内音频均为 CC0、无需署名）。
- **本次加工（仅格式 / 时长 / 电平，不改曲）**：`ffmpeg -i midnight_whispers.mp3 -t 74.4 -af "afade=t=out:st=72:d=2.4,volume=0.72" -ac 1 -ar 44100 -b:a 128k songs/jingyesi.mp3`。成品实测 **74.400s / mono / 44.1kHz / 128kbps / 峰值 0.7050 / 削波 0 / 跳变 0.0533 / RMS 0.1207**；与泠-171 谱面（首 3200 / 末 68800 / bpm75）及 `finish('clear')` 尾奏逻辑零冲突。
- **回退**：泠-171 自生成版**未删**，完整留档 `Other_docs/离线实验/jingyesi-v171-before-webtrack.mp3` + `gen_jingyesi_audio_v171.py`；更早 v167 / v163 / v162 / v160 / v158 / v153 备份仍在。换回只需 `cp` 回 `songs/jingyesi.mp3`。
- **A/B 候选（均已做成 74.4s / mono / 44.1kHz / 128kbps 可直接替换的同名规格）**，同为 CC0：
  - `Other_docs/离线实验/web-audio-candidates/READY-lonely-night.mp3` —《Lonely Night》by Centurion_of_war，源 https://opengameart.org/content/lonely-night ，原 64.43s，用 `atempo=0.8659` 拉长到 74.4s + 淡入淡出；峰值 0.779 / RMS 0.1084。
  - `Other_docs/离线实验/web-audio-candidates/READY-oriental-somber.mp3` —《Oriental Somber》by Tozan，源 https://opengameart.org/content/oriental-somber ，取原曲 30–104.4s + `volume=5.0` 提亮 + 淡入淡出；峰值 0.713 / RMS 0.1127。
- **原始下载件与 CC0 镜像清单**均留存在 `Other_docs/离线实验/web-audio-candidates/`（含 `manifests/`），便于复核授权与 SHA-256；运行时只读 `songs/jingyesi.mp3`，CC0 镜像与生成脚本均**不进发布包**。

### 泠-177 · 静夜思配乐换真国乐《Samurai Nights》（当前在用；泠-176 钢琴曲留档不删）

- **用户裁决**：「要国乐啊，这钢琴曲不得行啊」——泠-176 的《Midnight Whispers》频谱质心 428Hz / 低频占比 0.935，是低音钢琴铺底，非国乐，弃用。
- **当前 `songs/jingyesi.mp3` 来源**：《Samurai Nights》— 作者 **Maik Hoffmann（Majadroid）**，原作页 https://opengameart.org/content/samurai-nights ，许可 **CC-BY 3.0 / OGA-BY 3.0**（可商用 / 可修改，**须署名作者 Majadroid**；许可文本 https://creativecommons.org/licenses/by/3.0/ ，包内 `INFO.txt` 亦载明）。原作品是为 PaletteJam2 游戏 jam 所作，作者 LMMS 制作，随包公开全部单轨供二次编排。**真国乐铁证**：分轨文件名显式标注传统中国乐器 `Base-L1-Qin.mp3`（古琴）/ `Melody-L1-ErHu.mp3`（二胡）/ `Melody-L2-DiZi.mp3`（笛子）/ `Melody-L3-Qin.mp3`（古琴），页面描述原文 "instruments are traditional chinese ones - like a Erhu"。频谱复核印证：古琴轨质心 735Hz（低沉拨弦）、笛子轨 2988Hz（高频吹管）、二胡轨 1655Hz。
- **下载件**：`https://opengameart.org/sites/default/files/samurai-nights-by-majadroid.zip`（3.8MB），原始件与解包分轨均留 `Other_docs/离线实验/web-audio-candidates/samurai-nights/`，便于复核授权与 SHA-256。
- **本次加工（仅速度 / 时长 / 电平，不改曲、不改乐器）**：`ffmpeg -i Samurai-Nights-Demo.mp3 -af "atempo=0.92236,volume=0.625,afade=t=out:st=72:d=2.4,apad,atrim=0:74.4" -ac 1 -ar 44100 -b:a 128k songs/jingyesi.mp3`。原 Demo 68.624s / 峰值 1.0 / 削波 26 点（master 过满），用 `atempo` 拉长到 74.4s、`volume=0.625` 留出余量。成品实测 **74.400s / mono / 44.1kHz / 128kbps / 峰值 0.8511 / 削波 0 / 跳变 0.0413 / RMS 0.1884**，低频鼓点瞬态 0 次（无用户历轮嫌的打击声）。SHA-256 `ab2b91f93dc9849365488512dccc3010d319e44f37ca0f0edd7a299017a6afa1`。
- **署名要求（发布必读）**：本曲为 **CC-BY 3.0**，与泠-176 的 CC0 不同，正式发行时须在 credits 标注「Samurai Nights by Majadroid (Maik Hoffmann), CC-BY 3.0, https://opengameart.org/content/samurai-nights 」；若发行包不便署名，可回退到 CC0 曲目（见下）。
- **回退**：泠-176 钢琴曲《Midnight Whispers》**未删**，成品留档 `Other_docs/离线实验/web-audio-candidates/READY-midnight-whispers.mp3`；泠-171 自生成国乐风版留档 `Other_docs/离线实验/jingyesi-v171-before-webtrack.mp3` + `gen_jingyesi_audio_v171.py`，均可 `cp` 回 `songs/jingyesi.mp3`。谱面 / 判定 / config / 页面零改，dev 冒烟 110/110。

### 泠-185 · 静夜思谱面拍位对齐 129BPM 音乐网格（音频不变，仅改 note.t / bpm）

- **背景**：用户「总感觉这个谱面怎么弄怎么怪，你先排吧」。当前音频《Samurai Nights》实测约 129 BPM（465.116ms/拍，onset 相位从曲首起拍），泠-171 谱面 75BPM/800ms 等距与其不整除，note 逐颗漂离音乐拍点。
- **改动**：`data/poem-jingyesi.js` 全部 74 颗 note.t 落到 129BPM 拍网格（拍号×BEAT 取整，最大偏差 0.49ms）；`bpm:75→129`；节奏型：前奏 4 拍、字母 2 拍为主（4 字母字插 1 拍、6 字母字再插 1 拍 → 465/930ms 疏密）、字间 2 拍、句末→句读 2 拍、句读→下一句首 5 拍（2326ms 四句断开）。首 1860 / 末 68837ms、四句读 20000/37674/53953/68837、结算 68957、尾奏 5.4s。
- **零改**：音频文件 `songs/jingyesi.mp3`（哈希仍 `ab2b91f9…a6afa1`）、谱面结构（20 字组 / 74 颗 / 4 hold / 4 句读）、note 四项字段、判定窗 50/120/400、`engine/`、`config.js`、页面 UI；`finish('clear')` 不停音逻辑不变（仅注释时间同步）。
- **回退**：`data/poem-jingyesi.js.bak-pling185`（旧 75BPM 拍位）；`dev.html.bak-pling185`。dev 冒烟 119/119。
