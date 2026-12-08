import type { Vec2 } from '../handTracking/handTypes';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function distance2D(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function expSmooth(
  current: number,
  target: number,
  deltaSeconds: number,
  tauSeconds: number,
): number {
  if (tauSeconds <= 0) {
    return target;
  }

  const alpha = 1 - Math.exp(-deltaSeconds / tauSeconds);
  return current + (target - current) * alpha;
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge1 <= edge0) {
    return value >= edge1 ? 1 : 0;
  }

  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 按质量档位缩放基础粒子数量，并保留一个下限，避免结构被削得太空。 */
export function scaledCount(
  base: number,
  density: number,
  minimum = 1,
): number {
  const safeBase = Math.max(1, Math.round(base));
  const floor = Math.min(safeBase, Math.max(1, Math.round(minimum)));
  return Math.max(floor, Math.round(safeBase * clamp(density, 0.05, 1)));
}
