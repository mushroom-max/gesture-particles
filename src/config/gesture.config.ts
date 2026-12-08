export type GestureStateId =
  | 'idle'
  | 'gather'
  | 'release'
  | 'swipe'
  | 'spread';

/**
 * 手势状态机的全部判定参数。
 *
 * 坐标与速度约定：
 * - fist/openness/twoHandDistance 来自 handMetrics，范围约 0..1。
 * - speed 是手掌在显示空间里的移动速度，单位约为屏幕归一化距离/秒。
 * - twoHandDepth 是双手平均靠近程度，-1..1；正值表示更靠近镜头。
 * - twoHandDepthVelocity 是手掌尺度变化速度，约 1/秒。
 * - 所有时间单位为秒。
 */
export const GESTURE_CONFIG = {
  /** 握拳进入阈值：fist >= 该值时尝试进入 gather。 */
  fistEnter: 0.66,
  /** 握拳退出阈值：fist <= 该值时才允许离开 gather；中间区间保持原状态。 */
  fistExit: 0.4,

  /** 张手进入阈值：openness >= 该值时尝试进入 release。 */
  openEnter: 0.7,
  /** 张手退出阈值：openness <= 该值时才允许离开 release。 */
  openExit: 0.42,

  /** 双手距离（屏幕归一化距离）进入阈值：大于等于该值进入 spread。 */
  spreadEnterDistance: 0.34,
  /** 双手距离退出阈值：小于等于该值退出 spread；中间区间保持 spread。 */
  spreadExitDistance: 0.22,

  /**
   * 挥手触发速度。进入阈值高于常见的轻微抖动，
   * 并且需要持续 swipeConfirmSeconds 才真正触发。
   */
  swipeEnterSpeed: 0.66,
  /** 速度回落到该值以下才重新武装下一次挥手，防止一次挥动连续触发。 */
  swipeExitSpeed: 0.3,
  /** 速度需要连续超过进入阈值的时长，用来过滤单帧噪声。 */
  swipeConfirmSeconds: 0.07,
  /** 两次挥手之间的最小间隔。 */
  swipeCooldownSeconds: 0.5,
  /** swipe 作为瞬时状态保留的时长，用于统一的视觉响应窗口。 */
  swipeStateSeconds: 0.24,

  /** 任何稳定状态切换后的最短保持时间，避免握拳/张开来回跳。 */
  minStateSeconds: 0.12,
  /** 候选状态需要连续保持的时长，滤掉短暂跨过阈值的情况。 */
  stateConfirmSeconds: 0.06,

  /** 双手前推：连续靠近强度超过进入阈值后触发一次“放大/巨剑/跃迁”。 */
  pushEnter: 0.52,
  pushExit: 0.26,
  pushConfirmSeconds: 0.1,
  pushCooldownSeconds: 1.1,
  /** 双手后拉：连续远离强度，用于收缩场景。 */
  pullEnter: 0.46,
  pullExit: 0.2,
  pullConfirmSeconds: 0.12,

  /** 手部消失多久后强制回到 idle；期间主题会平滑收回到漂浮状态。 */
  handLostGraceSeconds: 0.3,
  /** 识别帧超过这个时间未更新时，按“手已丢失”处理，防止视频卡住后状态冻结。 */
  handFrameFreshSeconds: 0.35,
} as const;
