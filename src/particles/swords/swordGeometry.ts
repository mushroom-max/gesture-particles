import { createRandom, randomRange, type Random } from '../seededRandom';

export const SWORD_PART = {
  BLADE: 0,
  EDGE: 1,
  RUNE: 2,
  GUARD: 3,
  GRIP: 4,
  POMMEL: 5,
  TASSEL: 6,
  TIP: 7,
} as const;

export interface SwordTemplatePoint {
  x: number;
  y: number;
  z: number;
  part: number;
  size: number;
  stretch: number;
  seed: number;
  /** 低于这个 detail 时逐渐隐去，用来做“前推后细节显现”。 */
  detail: number;
}

/**
 * 一把古剑的粒子模板（局部坐标，剑尖朝 +Y，护手在 y≈0）。
 * 不是一根亮线：剑身有厚度、剑脊、刃口、铭文，护手/剑柄/剑首/剑穗各自成簇。
 * 所有剑共用这份模板，靠每把剑的缩放、朝向、色调和细节阈值产生差异。
 */
export function buildSwordTemplate(
  random: Random,
  density = 1,
): SwordTemplatePoint[] {
  const points: SwordTemplatePoint[] = [];
  const detailScale = Math.max(0.5, Math.min(1, density));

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

  // 剑身：靠刃口和剑尖更密，中心留一点空，形成剑脊。
  const bladeCount = Math.round(700 * detailScale);
  const edgeCount = Math.round(180 * detailScale);

  for (let i = 0; i < bladeCount; i += 1) {
    const y = 0.035 + Math.pow(random(), 0.78) * 0.955;
    const halfWidth = 0.105 * Math.pow(1 - y, 0.68) + 0.005;
    const side = randomRange(random, -1, 1);
    const x = side * halfWidth;
    const z =
      randomRange(random, -1, 1) *
      0.018 *
      (1 - Math.abs(side)) *
      (0.35 + (1 - y) * 0.65);
    const isFuller = Math.abs(side) < 0.22;
    push(
      x,
      y,
      z,
      isFuller && random() < 0.16 ? SWORD_PART.RUNE : SWORD_PART.BLADE,
      isFuller ? randomRange(random, 1.2, 2.2) : randomRange(random, 1.4, 2.9),
      1.0,
      0.18,
    );
  }

  // 刃口：沿剑身两侧的高光细线，粒子拉长，像金属反光。
  for (let i = 0; i < edgeCount; i += 1) {
    const y = 0.06 + Math.pow(random(), 0.72) * 0.92;
    const halfWidth = 0.105 * Math.pow(1 - y, 0.68) + 0.005;
    const side = random() < 0.5 ? -1 : 1;
    push(
      side * halfWidth * randomRange(random, 0.9, 1.02),
      y,
      randomRange(random, -0.004, 0.004),
      SWORD_PART.EDGE,
      randomRange(random, 1.3, 2.4),
      randomRange(random, 2.1, 3.6),
      0.08,
    );
  }

  // 剑尖：几颗更大的高光粒子，给 Bloom 一点“锋”。
  for (let i = 0; i < 14; i += 1) {
    push(
      randomRange(random, -0.012, 0.012),
      randomRange(random, 0.975, 1.015),
      randomRange(random, -0.008, 0.008),
      SWORD_PART.TIP,
      randomRange(random, 3.2, 6.0),
      randomRange(random, 1.0, 2.2),
      0.0,
    );
  }

  // 铭文：沿剑脊的短符文，只有前推/张手时才完全亮起。
  for (let glyph = 0; glyph < 9; glyph += 1) {
    const centerY = 0.16 + glyph * 0.083;
    const count = 5 + Math.floor(random() * 4);

    for (let i = 0; i < count; i += 1) {
      push(
        randomRange(random, -0.017, 0.017),
        centerY + randomRange(random, -0.018, 0.018),
        randomRange(random, 0.008, 0.015),
        SWORD_PART.RUNE,
        randomRange(random, 1.0, 1.8),
        randomRange(random, 1.6, 2.8),
        0.44,
      );
    }
  }

  // 护手：横向展开，末端略上翘，中心有宝珠。
  for (let i = 0; i < Math.round(96 * detailScale); i += 1) {
    const side = randomRange(random, -1, 1);
    const x = side * 0.185;
    const flare = Math.pow(Math.abs(side), 3) * 0.055;
    push(
      x,
      -0.018 + flare + randomRange(random, -0.012, 0.012),
      randomRange(random, -0.026, 0.026),
      SWORD_PART.GUARD,
      randomRange(random, 1.5, 3.2),
      randomRange(random, 1.2, 2.4),
      0.32,
    );
  }

  for (let i = 0; i < Math.round(26 * detailScale); i += 1) {
    const angle = randomRange(random, 0, Math.PI * 2);
    const radius = Math.pow(random(), 0.7) * 0.035;
    push(
      Math.cos(angle) * radius,
      -0.026 + Math.sin(angle) * radius * 0.7,
      0.02 + Math.sin(angle) * 0.012,
      SWORD_PART.GUARD,
      randomRange(random, 2.2, 4.2),
      1,
      0.36,
    );
  }

  // 剑柄：深色缠绳，带一点斜向缠绕的纹理。
  for (let i = 0; i < Math.round(128 * detailScale); i += 1) {
    const t = random();
    const y = -0.055 - t * 0.225;
    const wrap = Math.sin(t * 38.0) * 0.008;
    push(
      randomRange(random, -0.024, 0.024),
      y,
      randomRange(random, -0.019, 0.019) + wrap,
      SWORD_PART.GRIP,
      randomRange(random, 1.2, 2.3),
      randomRange(random, 1.4, 2.8),
      0.46,
    );
  }

  // 剑首：圆形配重。
  for (let i = 0; i < Math.round(36 * detailScale); i += 1) {
    const angle = randomRange(random, 0, Math.PI * 2);
    const radius = Math.sqrt(random()) * 0.034;
    push(
      Math.cos(angle) * radius,
      -0.31 + Math.sin(angle) * radius,
      randomRange(random, -0.014, 0.014),
      SWORD_PART.POMMEL,
      randomRange(random, 1.4, 2.8),
      1,
      0.5,
    );
  }

  // 剑穗：从剑首垂下，着色暗红；顶点着色器里会随时间/手速摆动。
  for (let i = 0; i < Math.round(86 * detailScale); i += 1) {
    const t = random();
    push(
      Math.sin(t * 6.2) * 0.028 * t + randomRange(random, -0.01, 0.01),
      -0.33 - t * 0.27,
      Math.cos(t * 5.1) * 0.022 * t + randomRange(random, -0.01, 0.01),
      SWORD_PART.TASSEL,
      randomRange(random, 1.4, 2.6),
      randomRange(random, 1.8, 3.2),
      0.42,
    );
  }

  return points;
}

export function buildSwordTemplateSet(
  seedCount = 4,
  density = 1,
): SwordTemplatePoint[][] {
  return Array.from({ length: seedCount }, (_, index) =>
    buildSwordTemplate(createRandom(0x51f3a1 + index * 7919), density),
  );
}
