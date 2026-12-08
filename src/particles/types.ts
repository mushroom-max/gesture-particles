import type * as THREE from 'three';
import type { GestureStateId } from '../config';
import type { Vec2 } from '../handTracking/handTypes';

export interface StarDescriptor {
  /** Normalized screen position x/y plus world depth z. */
  position: THREE.Vector3;
  size: number;
  haloSize: number;
  phase: number;
  speed: number;
  seed: number;
  color: THREE.Color;
}

/** 每帧传给主题的连续手部状态。主题只消费这里，不再自己解析关键点。 */
export interface HandGestureState {
  present: boolean;
  /** 0..1，张开程度。 */
  openness: number;
  /** 0..5，稳定后的手指数；0 为握拳。 */
  fingerCount: number;
  /** 0..1，手指从并拢到张开。 */
  fingerSpread: number;
  /** 手掌在屏幕平面内的旋转角（弧度，连续值）。 */
  palmAngle: number;
  /** 双手平均靠近程度，-1..1。 */
  palmDepth: number;
  /** 0..1，双手前推强度。 */
  push: number;
  /** 0..1，双手后拉强度。 */
  pull: number;
  /** 双手在屏幕上的归一化距离；单手时为 0。 */
  twoHandDistance: number;
  /** 手掌在屏幕上的移动速度。 */
  speed: number;
}

export interface FieldContext {
  time: number;
  delta: number;
  parallax: THREE.Vector2;
  focus: THREE.Vector3;
  focusVelocity: THREE.Vector3;
  focusActive: boolean;
  /** 稳定后的手势状态；主题不再接触原始 fist/openness/双手距离。 */
  gesture: GestureStateId;
  /** 连续手部状态：手指、旋转、前推等。 */
  hand: HandGestureState;
}

export interface ParticleLayer {
  readonly object: THREE.Object3D;
  update(context: FieldContext): void;
  resize?(aspect: number, pixelRatio: number): void;
  dispose(): void;
}

export interface HandFocusInput {
  point: Vec2;
  palm: Vec2;
  /** 手掌相对深度，-1..1，正值更靠近摄像头。 */
  palmDepth?: number;
  /** 食指指尖相对手掌的深度偏移，-1..1。 */
  tipDepth?: number;
  secondPalm?: Vec2 | null;
  secondPalmDepth?: number | null;
}
