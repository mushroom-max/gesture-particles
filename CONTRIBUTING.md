# Contributing

感谢愿意一起打磨这个项目。它是一个偏视觉与交互体验的前端作品，代码改动请尽量保持“可感知、可截图、可回滚”。

## 开发环境

- Node.js **>= 22.12**
- 推荐 Chrome / Edge 最新版（WebGL2 + WebAudio + getUserMedia）
- 摄像头只在 `localhost` 或 HTTPS 下可用

```bash
npm ci
npm run dev
```

打开终端里的地址即可。`npm run typecheck` 和 `npm run build` 是提交前的最低要求。

## 代码地图

```text
src/
  app.ts                    应用编排：模式、循环、输入、UI
  scenes/ParticleTestField   Three.js 场景、后期、主题切换、墨迹与观微
  themes/                    三幕主题：配色、英雄、章节、装配、事件
  particles/                 各层粒子：剑阵 / 花园 / 星系 / 拖尾
  ui/                        首屏、顶栏、章节卡、朱印、准星、声音
  gesture/                   手势状态机与组合追踪
  handTracking/              MediaPipe 封装（按需加载）
  audio/                     程序化环境音与音效
  config/                    手势阈值、画质、文案、存储键
```

## 改动原则

1. **不要随手改手势阈值。** `src/config/gesture.config.ts` 里的进入/退出阈值、确认时间、冷却时间都会直接影响体验稳定性。需要调整时，请说明场景、设备与前后对比。
2. **视觉改动请附截图。** 桌面 1440×900 + 手机竖屏 390×844 各一张；涉及动效的，附一段短视频或前后帧。
3. **保持首屏可玩。** 没有摄像头的人也应该能在 5 秒内进入指针模式看到完整效果。
4. **性能预算。** 新增粒子层或后处理前，先确认 `low` 画质仍能运行；不要把 MediaPipe 重新变成同步依赖。
5. **不要引入未授权素材。** 代码、字体、音频、纹理都必须是可商用/可再分发的，或由你原创。

## 提交信息

建议使用简短的祈使句，例如：

```text
feat: add chapter cards for three acts
fix: keep reticle hidden while chapter card is visible
docs: refresh screenshots and README
```

## 文档截图

README 使用的图片位于 `docs/screenshots/`，统一为 WebP，宽度不超过 1600px。更新视觉后请重新生成并压缩，避免仓库膨胀。

## 许可证

提交 PR 即表示你同意以 [MIT](LICENSE) 许可证贡献这些改动。
