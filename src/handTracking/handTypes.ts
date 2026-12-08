export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 extends Vec2 {
  z: number;
}

export type Handedness = 'Left' | 'Right' | 'Unknown';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down' | 'none';

export interface Fingertips {
  thumb: Vec2;
  index: Vec2;
  middle: Vec2;
  ring: Vec2;
  pinky: Vec2;
}

export interface FingerExtensions {
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

/** 识别层输出：21 个关键点，坐标仍是视频归一化坐标。 */
export interface TrackedHand {
  slot: number;
  handedness: Handedness;
  score: number;
  landmarks: Vec3[];
}

/** 映射后的手部状态：坐标统一为显示空间的 0..1。 */
export interface DisplayHand {
  handedness: Handedness;
  score: number;
  landmarks: Vec2[];
  palm: Vec2;
  fingertips: Fingertips;
  /** 0..1，越大越握紧。 */
  fist: number;
  /** 0..1，越大越张开。 */
  openness: number;
  /** 每根手指的伸展程度，0 卷曲、1 伸直。 */
  fingerExtensions: FingerExtensions;
  /** 稳定后的手指数：1..5；0 表示没有可识别的手指（握拳）。 */
  fingerCount: number;
  /** 0..1，手指由并拢到张开。 */
  fingerSpread: number;
  /** 手掌在屏幕平面内的旋转角（弧度，已展开到连续值）。 */
  palmAngle: number;
  /** 手掌尺度（显示空间归一化），用于估算靠近/远离镜头。 */
  palmSpan: number;
  /** 手掌相对会话基准的深度，正值表示更靠近摄像头。 */
  palmDepth: number;
  /** 手掌尺度变化速度（约 1/秒），正值表示正在向镜头前推。 */
  palmDepthVelocity: number;
  /** 食指指尖相对手掌的深度偏移，正值表示指尖更靠近摄像头。 */
  tipDepth: number;
  speed: number;
  direction: SwipeDirection;
}

export interface HandsFrame {
  hands: DisplayHand[];
  primary: DisplayHand | null;
  twoHandDistance: number | null;
  twoHandCenter: Vec2 | null;
  /** 双手平均靠近程度，-1..1，正值表示两只手都更靠近镜头。 */
  twoHandDepth: number;
  /** 双手平均尺度变化速度，约 1/秒；正值表示正在向镜头前推。 */
  twoHandDepthVelocity: number;
  receivedAt: number;
}

export const LANDMARK = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

export const HAND_LANDMARK_COUNT = 21;
