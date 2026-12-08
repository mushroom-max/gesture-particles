/**
 * 指针/触摸降级模式的合成手势参数。
 * 这些值只用于把鼠标或触摸事件翻译成状态机可识别的 fist/openness/speed，
 * 仍然走同一套 GestureStateMachine 阈值和防抖。
 */
export const POINTER_CONFIG = {
  /** 按住时的握拳程度。 */
  pressedFist: 0.85,
  pressedOpenness: 0.15,
  /** 松开后的张开程度，短暂保持以触发 release 事件。 */
  releasedFist: 0.1,
  releasedOpenness: 0.9,
  /** 不按时的中性姿态，低于握拳/张手的退出阈值，让状态机回到 idle。 */
  neutralFist: 0.3,
  neutralOpenness: 0.3,
  /** 松开后保持张开的时长。 */
  releaseHoldSeconds: 0.35,
  /** 指针速度平滑/衰减时间。 */
  speedSmoothingTauSeconds: 0.08,
  speedDecayTauSeconds: 0.15,
  /** 指针模式滚轮前推强度的衰减时间。 */
  pushDecayTauSeconds: 1.2,
  /** 单次事件的速度上限，避免跨屏瞬移产生异常大的数值。 */
  maxSpeed: 6,
} as const;
