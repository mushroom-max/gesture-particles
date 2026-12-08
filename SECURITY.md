# Privacy & Security

## 摄像头与手部数据

- 摄像头画面只在浏览器本地处理，**不会上传到任何服务器**。
- 手部关键点由本地加载的 MediaPipe WASM 模型计算，模型文件随站点一起分发。
- 项目没有后端、没有账号系统、没有分析脚本，也不写入任何画面数据。
- 可随时切换到「使用指针模式」，完全不请求摄像头权限。

## 本地存储

站点只使用 `localStorage` 保存少量偏好：

| key | 内容 |
| --- | --- |
| `gesture-particles:theme` | 上一次选择的一幕 |
| `gesture-particles:scene-mode` | 虚拟 3D / 实拍叠加 |
| `gesture-particles:seals:v1` | 已收集的朱印 |
| `gesture-particles:muted` | 声音开关 |

不包含任何个人身份信息，可在浏览器开发者工具中随时清除。

## 报告问题

如果你发现安全问题，请不要公开提交可利用细节；先通过仓库的私密渠道联系维护者，或在 issue 中只描述影响范围。
