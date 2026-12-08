import type { Vector3 } from 'three';
import type { ThemeId } from '../config';
import type { FieldContext, ParticleLayer } from '../particles/types';

export const BLOOM_LAYER = 1;

export interface ThemeView {
  aspect: number;
  pixelRatio: number;
  tanHalfFov: number;
  cameraZ: number;
  /** 前景特效、近景星尘和拖尾的粒子密度，1 为完整密度。 */
  density: number;
  /** 中景、背景雾的密度。 */
  backgroundDensity: number;
  /** 最远层星尘的密度；手机默认中档会明显降低它。 */
  farDensity: number;
  /** 让舞台做一次短促的镜头震动，用于巨剑落下、星系跃迁等重事件。 */
  requestShake?: (amount: number) => void;
}

export interface SwipeGesture {
  center: Vector3;
  velocity: Vector3;
  speed: number;
}

/**
 * 每一幕自己的“调色 + 镜头语言”。
 * 场景层只做插值，不关心某个主题具体长什么样；这样新增主题时
 * 不需要再改渲染管线，也能保证三幕的明暗、雾感、镜头呼吸有差异。
 */
export interface ThemeGrading {
  /** 线性曝光，配合 ACES tone mapping。 */
  exposure: number;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  vignette: number;
  aberration: number;
  grain: number;
  /** 切幕时的瞬时色，通常取该幕的主强调色。 */
  accent: string;
  /** 镜头随焦点移动的横向视差幅度（世界单位）。 */
  cameraDrift: number;
}

export interface ParticleTheme {
  readonly id: ThemeId;
  readonly layers: ParticleLayer[];
  /** 可选；未提供时使用场景默认调色。 */
  readonly grading?: ThemeGrading;
  update(context: FieldContext): void;
  /**
   * 进入一幕时的“成器”进度：0 是尚未成形的胚体，1 是完整画面。
   * 主题只把它当作视觉乘数，不参与任何手势判定。
   */
  setAssembly?(progress: number): void;
  onFist?(): void;
  onOpen?(): void;
  onSwipe?(gesture: SwipeGesture): void;
  /** 双手同时向镜头前推；连续强度在 context.hand.push。 */
  onPush?(): void;
  /** 双手后拉。 */
  onPull?(): void;
  /** 稳定手指数变化，1..5；0 表示握拳。 */
  onFingerCountChange?(count: number): void;
  reset?(): void;
  resize?(aspect: number, pixelRatio: number): void;
  dispose(): void;
}
