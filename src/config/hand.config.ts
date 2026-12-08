export const HAND_CONFIG = {
  numHands: 2,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.45,
  targetDetectionFps: 45,
  resetFilterAfterMs: 380,
  noHandHintDelayMs: 3000,
  primaryKeepRadius: 0.24,
  // 仅用于调试 HUD 的方向箭头，不参与手势状态机判定。
  swipeSpeedThreshold: 0.42,
  oneEuro: {
    // 归一化坐标下的速度量级约为 0.5~3/s。
    // 比早期版本降低静止平滑、提高速度响应，指尖跟随更贴手。
    minCutoff: 1.8,
    beta: 4.5,
    dCutoff: 1.2,
  },
  fistSmoothingTauSeconds: 0.075,
  velocitySmoothingTauSeconds: 0.075,
  fingerSpreadSmoothingTauSeconds: 0.1,
  spanSmoothingTauSeconds: 0.09,
  depthVelocitySmoothingTauSeconds: 0.11,
  /** 手掌尺度相对基准每增加 100%，深度记为 1。 */
  palmDepthGain: 2.4,
  /** 手指关节从伸直到卷曲的归一化角度范围（弧度）。 */
  fingerCurlAngleScale: 1.72,
  /** 指尖到 MCP 的直线距离 / 三节指骨长度，低于该值视为卷曲。 */
  fingerRatioCurl: 0.58,
  /** 高于该值视为伸直。 */
  fingerRatioOpen: 0.93,
  /** 单根手指伸展超过该值计入手指数。 */
  fingerExtendedThreshold: 0.56,
  /** 拇指单独用略低的阈值：拇指外张时关节角度天然没有四指那么直。 */
  thumbExtendedThreshold: 0.5,
  /** 拇指尖到食指 MCP 的距离 / 手掌尺度，用于判断拇指是否张开。 */
  thumbReachCurl: 0.35,
  thumbReachOpen: 0.8,
  /** 拇指尖离开掌心 / 手掌尺度，用于区分“拇指外张”和“拇指收在掌心”。 */
  thumbSpreadCurl: 0.35,
  thumbSpreadOpen: 0.82,
  /** 食指到小指指尖跨度 / 手掌尺度，用于判断并拢/张开。 */
  fingerSpanTogether: 0.82,
  fingerSpanWide: 1.72,
  /** 手指数需要稳定这么久才更新，避免逐帧跳动。 */
  fingerCountConfirmMs: 90,
} as const;
