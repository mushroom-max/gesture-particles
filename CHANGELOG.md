# Changelog

## 0.1.0 — 2026-12-09

首个可展示版本。

### 体验

- 三幕叙事：万剑归宗 / 万物复苏 / 星际穿越，每幕一个主角与独立调色。
- 首屏 live attract：粒子在入口处自行巡游，点选幕名即时换场。
- 章节卡：幕名、英文、题记与隐藏定式提示。
- 朱印系统：三步定式完成后落印，三枚集齐显示「手卷已成」。
- 墨迹拖尾：手/指针移动留下会被 Bloom 吃掉的粒子笔触。
- 观微镜：停住约 1.1 秒放大焦点，移动收起。
- 程序化声音：三套 drone + 章节/落印/前推/挥手音效，可静音。
- 指针模式：无摄像头也能完成全部交互。

### 工程

- Vite + TypeScript + Three.js + MediaPipe，无 UI 框架。
- MediaPipe 改为按需动态加载；首屏 JS 从约 950 kB 降到约 798 kB。
- 手势阈值、状态机与事件流与视觉层解耦。
- 画质三档；`prefers-reduced-motion` 降级。
- 本地推理，不上传摄像头画面。

### 仓库

- README、MIT LICENSE、CONTRIBUTING、SECURITY。
- GitHub Actions：typecheck + build。
- Issue / PR 模板。
- README 截图（WebP，约 0.8 MB）。
