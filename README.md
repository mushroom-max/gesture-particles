<div align="center">

# 用手，扰动一片微光

**Gesture Particles** · 三种东方意象，一双手调度

[![Node](https://img.shields.io/badge/node-%3E%3D22.12-3c873a?style=flat-square)](https://nodejs.org/)
[![Three.js](https://img.shields.io/badge/three.js-0.187-000000?style=flat-square&logo=three.js)](https://threejs.org/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-HandLandmarker-0097a7?style=flat-square)](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)
[![License](https://img.shields.io/badge/license-MIT-d9a441?style=flat-square)](LICENSE)
[![CI](https://github.com/mushroom-max/gesture-particles/actions/workflows/ci.yml/badge.svg)](https://github.com/mushroom-max/gesture-particles/actions/workflows/ci.yml)

</div>

![三幕手卷](./docs/screenshots/hero.webp)

> 一个在浏览器里运行的交互艺术体验。摄像头识别手势，Three.js 粒子在三幕东方意象中回应你——剑阵、花海与星河都不是贴图，而是程序化粒子与 GLSL。
>
> 所有识别都在本地完成，画面不会离开这台设备。

<p align="center">
  <a href="https://exquisite-entremet-3a7048.netlify.app"><strong>在线演示</strong></a>
  ·
  <a href="#快速开始">快速开始</a>
  ·
  <a href="#手势">手势</a>
  ·
  <a href="#技术架构">设计说明</a>
</p>

> 线上演示部署在 Netlify，可能落后于 `main`。重新部署方式见[部署](#部署)。

---

## 这是什么

一个「用手卷看画」的网页：

1. **入画**：首屏本身就是活的。粒子在三幕之间缓慢巡游，点选任一幕即可进入。
2. **游观**：进入后先看到一枚章节卡——第几幕、这一幕的名字、以及一条只有做完才会显现的「定式」。
3. **留印**：按定式完成三个动作，落下一枚朱印。三幕集齐，手卷完成。

没有分数、没有排行榜、没有账号。只有三幕、一双手和一点耐心。

### 三幕

| 幕 | 意象 | 主角 | 朱印 |
| --- | --- | --- | --- |
| 第一幕 | **万剑归宗** | 巨剑凝实、斩落、溃散；剑群如雁阵 | 剑 |
| 第二幕 | **万物复苏** | 一朵压住画面的牡丹，其余花苞退成景深 | 花 |
| 第三幕 | **星际穿越** | 带环的土星，行星按真实比例层级退后 | 星 |

## 截图

| 首屏 · 活着的入口 | 章节卡 · 入画 |
| --- | --- |
| ![首屏](./docs/screenshots/gate.webp) | ![章节卡](./docs/screenshots/chapter.webp) |
| **朱印 · 定式完成** | **六项手势 · 指针模式** |
| ![朱印](./docs/screenshots/seals.webp) | ![指针](./docs/screenshots/pointer.webp) |

<p align="center">
  <img src="./docs/screenshots/mobile.webp" width="300" alt="手机竖屏" />
</p>

## 快速开始

要求 **Node.js >= 22.12**。

```bash
git clone https://github.com/mushroom-max/gesture-particles.git
cd gesture-particles
npm ci
npm run dev
```

打开终端输出的地址（默认 `http://localhost:5173`）。摄像头权限只在 `localhost` 或 HTTPS 下可用；没有摄像头也可以直接选择「使用指针模式」。

### 脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | Vite 开发服务器 |
| `npm run typecheck` | TypeScript 类型检查（`noEmit`） |
| `npm run build` | 类型检查 + 生产构建到 `dist/` |
| `npm run preview` | 预览生产构建 |

## 手势

### 第一幕 · 万剑归宗

| 手势 | 反馈 |
| --- | --- |
| 握拳 | 收剑成阵，旋转加速 |
| 张开五指 | 万剑齐发，剑屑飞散 |
| 双掌前推 | 巨剑出鞘，斩落 |
| 双手拉开 | 剑域扩张，远剑拉近 |
| 快速挥手 | 剑气弧光，银白拖尾 |
| 1–5 指 | 切换阵形；并拢/张开改变开合 |

### 第二幕 · 万物复苏

| 手势 | 反馈 |
| --- | --- |
| 握拳 | 百花含苞，暖金收拢 |
| 张开五指 | 百花齐放，花瓣层层展开 |
| 1–5 指 | 切换花种；并拢/张开改变花冠 |
| 双掌前推 | 花海放大，花瓣纹理显现 |
| 双手拉开 | 花田铺满全屏 |
| 快速挥手 | 花瓣飞散，花粉光尘 |

### 第三幕 · 星际穿越

| 手势 | 反馈 |
| --- | --- |
| 握拳 | 引力坍缩，行星加速绕流 |
| 张开五指 | 星环扩散，深空点亮 |
| 1–5 指 | 聚焦行星；并拢/张开改变轨道 |
| 双掌前推 | 跃迁放大，行星细节显现 |
| 双手拉开 | 展开完整太阳系 |
| 快速挥手 | 星轨拉丝，局部跃迁 |

### 定式与朱印

每幕有一条隐藏的三步定式。章节卡上会给出提示，完成后落印：

| 幕 | 定式 |
| --- | --- |
| 万剑归宗 | 握拳 → 双掌前推 → 张开 |
| 万物复苏 | 张开 → 双手拉开 → 握拳 |
| 星际穿越 | 双掌前推 → 双手拉开 → 快速挥手 |

朱印保存在本地；集齐三枚后首屏会出现「三印已成 · 手卷已成」。

## 体验细节

- **首屏即场景**：不是一张静态封面，粒子会自己巡游；点选幕名会即时换场。
- **两种进入方式**：虚拟 3D（默认）或叠加现实；也可以完全不碰摄像头，用指针完成全部交互。
- **指针模式**：左键按住聚拢、滚轮前推、数字键 1–5 切换；右键按住拖动可 3D 环绕观赏。
- **墨迹拖尾**：手或指针移动时留下一条会被 Bloom 吃掉的粒子笔触。
- **每幕一套调色**：曝光、Bloom、暗角、色差、颗粒与相机漂移都随幕变化，不是同一套参数换颜色。
- **画质**：高 / 中 / 低三档，低画质仍保留完整的叙事与手势反馈。
- **可访问性**：`prefers-reduced-motion` 下关闭章节卡动画与背景呼吸；所有按钮可键盘聚焦。

## 技术架构

```text
src/
  app.ts                     应用编排：模式、循环、输入、UI
  scenes/ParticleTestField.ts Three.js 场景、后期、主题过渡、墨迹、环绕
  themes/                    三幕主题：配色、英雄、章节、装配、事件
  particles/                 粒子层：剑阵/花园/星系/拖尾/背景
  ui/                        首屏、顶栏、章节卡、朱印、手势提示
  gesture/                   手势状态机、特征提取、组合追踪
  handTracking/              MediaPipe 封装（按需加载）
  config/                    手势阈值、画质、文案、存储键
```

### 几个刻意的选择

- **不引入 React / GSAP / 动画库。** 整个体验是一个 WebGL 舞台，DOM 只承担叙事层（首屏、章节卡、朱印、HUD）。新增依赖前先问：它能否被 30 行原生代码替代？
- **MediaPipe 按需加载。** 首屏不背识别引擎；只有用户选择「进入 3D 世界」后才动态 `import()`，首包从约 950 kB 降到约 798 kB（gzip 204 kB）。
- **手势阈值集中在一个文件。** `src/config/gesture.config.ts` 的进入/退出阈值、确认时间与冷却时间是体验稳定性的核心，视觉改动不应顺手改它。
- **每幕只有一个主角。** 与其继续加粒子层，不如让剑碑、牡丹、土星各自占住画面，其余元素退成景深。
- **本地优先。** 没有后端、没有分析脚本、没有上传；模型与 WASM 随站点分发。

## 性能

| 产物 | 大小 |
| --- | --- |
| 首屏 JS | 797.69 kB（gzip 203.66 kB） |
| MediaPipe 识别 chunk（按需） | 153.92 kB（gzip 45.35 kB） |
| CSS | 29.60 kB（gzip 6.96 kB） |
| 本地 WASM + 模型 | 约 21.7 MB（首次开启摄像头时加载并缓存） |

- 目标 60fps；粒子密度随幕与画质变化。
- 低画质会降低粒子密度、Bloom 分辨率与 DPR。
- 摄像头推理目标 45fps，与渲染循环解耦；检测不到手超过 3 秒会提示。

## 浏览器支持

| 浏览器 | 状态 |
| --- | --- |
| Chrome / Edge 最新版 | 推荐 |
| Safari 17+ | 基本可用；MediaPipe 首次加载较慢 |
| Firefox | 指针模式可用；摄像头路径未充分测试 |
| 移动端 | 竖屏可用，横屏体验更佳 |

需要 WebGL2 与 `getUserMedia`。iOS 上摄像头必须由用户手势触发。

## 隐私

- 摄像头画面只在本地推理，**不上传**。
- 没有后端、账号、Cookie 分析或第三方统计。
- 只在 `localStorage` 保存主题、场景模式与朱印状态。
- 详见 [SECURITY.md](SECURITY.md)。

## 部署

### Netlify

仓库已包含 `netlify.toml`：

```toml
[build]
  command = "npm run build"
  publish = "dist"
```

把仓库连接到 Netlify，或本地构建后把 `dist/` 拖到 Netlify Drop 即可。

### GitHub Pages

`vite.config.ts` 使用 `base: './'`，资源与 MediaPipe 路径都是相对路径，可直接部署到项目页。构建后发布 `dist/`，或在仓库 Settings → Pages 中选择 GitHub Actions 并添加 Pages 工作流。

> 摄像头在 GitHub Pages 的 HTTPS 下可用；不要用 `file://` 直接打开 `dist/index.html`。

## 项目状态

- ✅ P0：活的入口、三幕切换、清晰 HUD
- ✅ P1：每幕主角、分幕调色、章节过渡、冲击帧
- ✅ P2：章节卡、装配动画、朱印定式
- ✅ P3：墨迹拖尾、右键环绕、移动端收敛
- ✅ P4：GitHub 展示版（README、CI、模板、MIT）
- ⏳ 后续：分享卡、更多花种、性能剖析、英文文档扩展

## 参与

欢迎提 issue 或 PR。请先读 [CONTRIBUTING.md](CONTRIBUTING.md)。涉及视觉的改动请附桌面与手机截图。版本变化见 [CHANGELOG.md](CHANGELOG.md)。

## License

[MIT](LICENSE) © 2026 Gesture Particles contributors

## Credits

- [Three.js](https://threejs.org/) — WebGL 渲染与后期
- [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) — 本地手部关键点
- 字体使用系统宋体 / Noto Serif CJK 回退，不随仓库分发字体文件

---

<details>
<summary><strong>English</strong></summary>

**Gesture Particles** is a browser-based interactive art experience: a webcam reads your hand, and Three.js particles answer across three Eastern acts — a sword formation, a peony garden, and a planetary system. All inference runs locally; no frames are uploaded.

- Three acts, each with one hero object, its own color grading, and a hidden three-step "seal" combo.
- Live attract-mode gate, chapter cards, ink trail, and a dwell-triggered magnifier.
- Pointer-only mode for visitors without a camera.
- Vite + TypeScript + Three.js + MediaPipe; no React, no animation framework.
- MIT licensed. See the Chinese sections above for setup, gestures, architecture, and deployment.

```bash
npm ci
npm run dev
```

</details>

