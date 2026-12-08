import { createRandom, randomRange } from '../seededRandom';
import { SWORD_PART } from './swordGeometry';

export interface GiantSwordPoint {
  x: number;
  y: number;
  z: number;
  part: number;
  size: number;
  stretch: number;
  seed: number;
  detail: number;
}

/**
 * 巨剑的点云。局部坐标：剑尖朝 +Y，剑柄在 y≈0 以下，整把剑高约 9 个世界单位。
 * 刃口、剑脊、铭文、护手、缠柄、剑首、剑穗分别采样，保证近看有真正的剑的框架。
 */
export function buildGiantSwordPoints(density = 1): GiantSwordPoint[] {
  const random = createRandom(0x9e3779b1);
  const points: GiantSwordPoint[] = [];
  const scale = Math.max(0.35, density);

  const push = (
    x: number,
    y: number,
    z: number,
    part: number,
    size: number,
    stretch: number,
    detail: number,
  ): void => {
    points.push({
      x,
      y,
      z,
      part,
      size,
      stretch,
      seed: random(),
      detail,
    });
  };

  const bladeCount = Math.round(11500 * scale);
  const edgeCount = Math.round(2600 * scale);

  for (let i = 0; i < bladeCount; i += 1) {
    const t = Math.pow(random(), 0.86);
    const y = 0.55 + t * 6.95;
    const halfWidth = 0.72 * Math.pow(1 - t, 0.6) + 0.035;
    const side = randomRange(random, -1, 1);
    const x = side * halfWidth;
    const z =
      randomRange(random, -1, 1) *
      0.16 *
      (1 - Math.abs(side)) *
      (0.35 + (1 - t) * 0.65);
    const isFuller = Math.abs(side) < 0.16;

    push(
      x,
      y,
      z,
      isFuller && random() < 0.2 ? SWORD_PART.RUNE : SWORD_PART.BLADE,
      isFuller ? randomRange(random, 1.0, 2.0) : randomRange(random, 1.3, 2.8),
      1.0,
      0.16,
    );
  }

  for (let i = 0; i < edgeCount; i += 1) {
    const t = Math.pow(random(), 0.78);
    const y = 0.58 + t * 6.92;
    const halfWidth = 0.72 * Math.pow(1 - t, 0.6) + 0.035;
    const side = random() < 0.5 ? -1 : 1;

    push(
      side * halfWidth * randomRange(random, 0.94, 1.02),
      y,
      randomRange(random, -0.018, 0.018),
      SWORD_PART.EDGE,
      randomRange(random, 1.1, 2.4),
      randomRange(random, 2.8, 4.4),
      0.05,
    );
  }

  for (let glyph = 0; glyph < 22; glyph += 1) {
    const centerY = 1.0 + glyph * 0.26;
    const count = Math.max(4, Math.round(6 * scale));

    for (let i = 0; i < count; i += 1) {
      push(
        randomRange(random, -0.1, 0.1),
        centerY + randomRange(random, -0.06, 0.06),
        randomRange(random, 0.17, 0.2),
        SWORD_PART.RUNE,
        randomRange(random, 1.2, 2.4),
        randomRange(random, 2.0, 3.6),
        0.34,
      );
    }
  }

  const guardCount = Math.round(2800 * scale);

  for (let i = 0; i < guardCount; i += 1) {
    const side = randomRange(random, -1, 1);
    const x = side * 1.28;
    const flare = Math.pow(Math.abs(side), 3) * 0.34;

    push(
      x,
      0.35 + flare + randomRange(random, -0.07, 0.07),
      randomRange(random, -0.2, 0.2),
      SWORD_PART.GUARD,
      randomRange(random, 1.3, 2.8),
      randomRange(random, 1.4, 2.6),
      0.28,
    );
  }

  const gripCount = Math.round(2200 * scale);

  for (let i = 0; i < gripCount; i += 1) {
    const t = random();
    const y = 0.28 - t * 0.92;
    const wrap = Math.sin(t * 42.0) * 0.035;

    push(
      randomRange(random, -0.18, 0.18),
      y,
      randomRange(random, -0.15, 0.15) + wrap,
      SWORD_PART.GRIP,
      randomRange(random, 1.0, 2.0),
      randomRange(random, 1.5, 3.0),
      0.38,
    );
  }

  const pommelCount = Math.round(700 * scale);

  for (let i = 0; i < pommelCount; i += 1) {
    const angle = randomRange(random, 0, Math.PI * 2);
    const radius = Math.sqrt(random()) * 0.25;

    push(
      Math.cos(angle) * radius,
      -0.72 + Math.sin(angle) * radius,
      randomRange(random, -0.17, 0.17),
      SWORD_PART.POMMEL,
      randomRange(random, 1.2, 2.6),
      1,
      0.42,
    );
  }

  const tasselCount = Math.round(900 * scale);

  for (let i = 0; i < tasselCount; i += 1) {
    const t = random();
    const spread = 0.05 + t * 0.16;

    push(
      Math.sin(t * 7.5 + randomRange(random, -0.2, 0.2)) * spread,
      -0.8 - t * 0.85,
      Math.cos(t * 6.2) * spread * 0.8 + randomRange(random, -0.03, 0.03),
      SWORD_PART.TASSEL,
      randomRange(random, 1.1, 2.2),
      randomRange(random, 2.0, 3.6),
      0.36,
    );
  }

  const tipCount = Math.round(220 * scale);

  for (let i = 0; i < tipCount; i += 1) {
    push(
      randomRange(random, -0.055, 0.055),
      randomRange(random, 7.35, 7.55),
      randomRange(random, -0.05, 0.05),
      SWORD_PART.TIP,
      randomRange(random, 2.2, 4.6),
      randomRange(random, 1.2, 2.6),
      0,
    );
  }

  return points;
}
