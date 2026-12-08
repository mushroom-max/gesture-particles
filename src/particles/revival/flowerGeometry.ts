import { Color } from 'three';
import { createRandom, randomRange } from '../seededRandom';

export const FLOWER_PART = {
  PETAL: 0,
  PETAL_EDGE: 1,
  VEIN: 2,
  STAMEN: 3,
  ANTHER: 4,
  STEM: 5,
  LEAF: 6,
  LEAF_VEIN: 7,
  POLLEN: 8,
  PISTIL: 9,
} as const;

export type FlowerSpecies = 0 | 1 | 2 | 3 | 4;

export interface FlowerPoint {
  x: number;
  y: number;
  z: number;
  closedX: number;
  closedY: number;
  closedZ: number;
  r: number;
  g: number;
  b: number;
  size: number;
  part: number;
  stretch: number;
  spark: number;
  detail: number;
  angle: number;
  seed: number;
}

interface SpeciesConfig {
  petalLayers: number;
  petalsPerLayer: readonly number[];
  length: number;
  width: number;
  widthPower: number;
  tiltOuter: number;
  tiltInner: number;
  cup: number;
  ruffle: number;
  recurve: number;
  notch: boolean;
  surfacePerPetal: number;
  edgePerPetal: number;
  veinPerPetal: number;
  base: string;
  mid: string;
  tip: string;
  vein: string;
  stamen: string;
  anther: string;
  stem: string;
  leaf: string;
  stamenCount: number;
  stamenLength: number;
  leaves: number;
}

const SPECIES: Record<FlowerSpecies, SpeciesConfig> = {
  0: {
    petalLayers: 1,
    petalsPerLayer: [5],
    length: 0.82,
    width: 0.52,
    widthPower: 0.52,
    tiltOuter: 0.5,
    tiltInner: 0.5,
    cup: 0.12,
    ruffle: 0.04,
    recurve: 0.04,
    notch: false,
    surfacePerPetal: 300,
    edgePerPetal: 38,
    veinPerPetal: 38,
    base: '#d95579',
    mid: '#f39bb2',
    tip: '#ffe2e8',
    vein: '#fff4f7',
    stamen: '#f0c36a',
    anther: '#ffe29a',
    stem: '#54744a',
    leaf: '#6c9260',
    stamenCount: 24,
    stamenLength: 0.34,
    leaves: 2,
  },
  1: {
    petalLayers: 1,
    petalsPerLayer: [5],
    length: 0.74,
    width: 0.48,
    widthPower: 0.5,
    tiltOuter: 0.48,
    tiltInner: 0.48,
    cup: 0.1,
    ruffle: 0.05,
    recurve: 0.05,
    notch: true,
    surfacePerPetal: 280,
    edgePerPetal: 36,
    veinPerPetal: 36,
    base: '#e88ba7',
    mid: '#ffc5d4',
    tip: '#fff6f8',
    vein: '#ffffff',
    stamen: '#f2cb7e',
    anther: '#ffe6a7',
    stem: '#5d7c51',
    leaf: '#789a6b',
    stamenCount: 20,
    stamenLength: 0.3,
    leaves: 1,
  },
  2: {
    petalLayers: 2,
    petalsPerLayer: [6, 6],
    length: 1.12,
    width: 0.35,
    widthPower: 0.46,
    tiltOuter: 0.28,
    tiltInner: 0.52,
    cup: 0.2,
    ruffle: 0.03,
    recurve: 0.3,
    notch: false,
    surfacePerPetal: 240,
    edgePerPetal: 34,
    veinPerPetal: 34,
    base: '#e9e3d4',
    mid: '#fff9ec',
    tip: '#f6e3b0',
    vein: '#fffdf7',
    stamen: '#e8c373',
    anther: '#ffe09a',
    stem: '#557a4e',
    leaf: '#6e9662',
    stamenCount: 7,
    stamenLength: 0.82,
    leaves: 2,
  },
  3: {
    petalLayers: 1,
    petalsPerLayer: [6],
    length: 1.24,
    width: 0.14,
    widthPower: 0.3,
    tiltOuter: 0.16,
    tiltInner: 0.16,
    cup: 0.04,
    ruffle: 0.01,
    recurve: 0.62,
    notch: false,
    surfacePerPetal: 240,
    edgePerPetal: 34,
    veinPerPetal: 34,
    base: '#a9213b',
    mid: '#d64255',
    tip: '#ff9d7a',
    vein: '#ffcf9e',
    stamen: '#d8a35b',
    anther: '#ffd27b',
    stem: '#4c6b46',
    leaf: '#5f8054',
    stamenCount: 7,
    stamenLength: 1.38,
    leaves: 0,
  },
  4: {
    petalLayers: 4,
    petalsPerLayer: [6, 7, 7, 6],
    length: 1.08,
    width: 0.64,
    widthPower: 0.6,
    tiltOuter: 0.38,
    tiltInner: 1.08,
    cup: 0.2,
    ruffle: 0.22,
    recurve: 0.02,
    notch: false,
    surfacePerPetal: 330,
    edgePerPetal: 48,
    veinPerPetal: 44,
    base: '#b3264c',
    mid: '#e05a77',
    tip: '#ffd2c8',
    vein: '#ffd5b8',
    stamen: '#e8bd68',
    anther: '#ffe19a',
    stem: '#4f7248',
    leaf: '#668d5b',
    stamenCount: 30,
    stamenLength: 0.34,
    leaves: 2,
  },
};

function colorWithAlpha(hex: string): Color {
  return new Color(hex);
}

/**
 * 生成一朵花的粒子模板。坐标是局部坐标：花心在原点，花瓣向外/向上展开，
 * 花茎向 -Y 垂下。x/y/z 是开放姿态，closed* 是含苞姿态，顶点着色器按 bloom 插值。
 */
export function buildFlowerTemplate(
  species: FlowerSpecies,
  seed: number,
): FlowerPoint[] {
  const random = createRandom(seed);
  const config = SPECIES[species];
  const points: FlowerPoint[] = [];
  const baseColor = colorWithAlpha(config.base);
  const midColor = colorWithAlpha(config.mid);
  const tipColor = colorWithAlpha(config.tip);
  const veinColor = colorWithAlpha(config.vein);
  const stamenColor = colorWithAlpha(config.stamen);
  const antherColor = colorWithAlpha(config.anther);
  const stemColor = colorWithAlpha(config.stem);
  const leafColor = colorWithAlpha(config.leaf);

  const add = (
    x: number,
    y: number,
    z: number,
    color: Color,
    size: number,
    part: number,
    stretch: number,
    spark: number,
    detail: number,
    angle = Math.atan2(y, x),
    collapse = true,
  ): void => {
    const jitter = 0.006;
    const closedX = collapse
      ? x * (0.1 + random() * 0.05) + randomRange(random, -jitter, jitter)
      : x;
    const closedY = collapse
      ? y * (0.1 + random() * 0.05) + randomRange(random, -jitter, jitter)
      : y;
    const closedZ = collapse
      ? 0.06 +
        z * 0.16 +
        Math.hypot(closedX, closedY) * 0.2 +
        randomRange(random, -0.015, 0.015)
      : z;

    points.push({
      x,
      y,
      z,
      closedX,
      closedY,
      closedZ,
      r: color.r,
      g: color.g,
      b: color.b,
      size,
      part,
      stretch,
      spark,
      detail,
      angle,
      seed: random(),
    });
  };

  const petalColor = (u: number, edge: number): Color => {
    const color = baseColor.clone().lerp(midColor, Math.min(1, u * 1.2));
    color.lerp(tipColor, Math.max(0, u - 0.55) * 1.5 + edge * 0.18);
    return color;
  };

  const addPetal = (
    angle: number,
    layer: number,
    layerCount: number,
    petalIndex: number,
  ): void => {
    const layerFraction = layerCount <= 1 ? 0 : layer / (layerCount - 1);
    const length =
      config.length *
      (1 - layerFraction * 0.17) *
      (0.92 + random() * 0.14);
    const width =
      config.width *
      (1 - layerFraction * 0.12) *
      (0.9 + random() * 0.16);
    const tilt =
      config.tiltOuter +
      (config.tiltInner - config.tiltOuter) * layerFraction;
    const cup = config.cup * (0.7 + random() * 0.5);
    const ruffle = config.ruffle;
    const angleJitter = randomRange(random, -0.09, 0.09);
    const petalAngle =
      angle +
      angleJitter +
      (petalIndex % 2 === 0 ? 0.02 : -0.02) * layerFraction;
    const cosA = Math.cos(petalAngle);
    const sinA = Math.sin(petalAngle);
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const phase = random() * 6.283;

    const pointOnPetal = (u: number, v: number): {
      x: number;
      y: number;
      z: number;
      color: Color;
    } => {
      let profile =
        Math.pow(Math.sin(Math.min(1, u) * Math.PI * 0.93), config.widthPower) *
        (1 - u * 0.16);

      if (config.notch && u > 0.78) {
        profile *= 0.28 + 0.72 * Math.min(1, Math.abs(v) / 0.34);
      }

      const lateral = width * profile * v;
      const radial = length * u;
      let lift =
        cup * (1 - Math.abs(v)) * Math.sin(u * Math.PI) +
        Math.sin(u * Math.PI * 0.82) * 0.03;
      lift -=
        config.recurve *
        Math.pow(Math.max(0, u - 0.42) / 0.58, 1.7) *
        (0.6 + config.length * 0.4);
      lift +=
        ruffle *
        Math.sin(v * 9.5 + u * 8.0 + phase) *
        u *
        u *
        0.5;

      const radialRotated = radial * cosT - lift * sinT;
      const liftRotated = radial * sinT + lift * cosT;
      const x = cosA * radialRotated - sinA * lateral;
      const y = sinA * radialRotated + cosA * lateral;
      const z = liftRotated;

      const color = petalColor(u, Math.abs(v));
      // 外层偏亮、内层偏深，叠瓣之间才有层次。
      if (layerCount > 1) {
        color.lerp(
          new Color('#ffe4d2'),
          (1 - layerFraction) * 0.2,
        );
        color.lerp(
          new Color('#7d1f40'),
          layerFraction * 0.24,
        );
      }

      return {
        x: x + randomRange(random, -0.006, 0.006),
        y: y + randomRange(random, -0.006, 0.006),
        z: z + randomRange(random, -0.005, 0.005),
        color,
      };
    };

    for (let i = 0; i < config.surfacePerPetal; i += 1) {
      const u = Math.pow(random(), 0.72);
      const v = randomRange(random, -1, 1);
      const point = pointOnPetal(u, v);
      add(
        point.x,
        point.y,
        point.z,
        point.color,
        randomRange(random, 1.9, 3.7) * (1.05 - layerFraction * 0.1),
        FLOWER_PART.PETAL,
        randomRange(random, 0.9, 1.5),
        0,
        0.04,
        Math.atan2(point.y, point.x),
      );
    }

    // 花瓣边缘沿整条轮廓连续采样，形成清楚的剪影，而不是随机散点。
    for (const side of [-1, 1]) {
      for (let i = 0; i < config.edgePerPetal; i += 1) {
        const u =
          0.04 + (i / Math.max(config.edgePerPetal - 1, 1)) * 0.93;
        const point = pointOnPetal(
          u,
          side * randomRange(random, 0.93, 1.0),
        );
        add(
          point.x,
          point.y,
          point.z,
          point.color.clone().lerp(veinColor, 0.34),
          randomRange(random, 1.8, 3.4),
          FLOWER_PART.PETAL_EDGE,
          randomRange(random, 2.6, 4.0),
          0.1,
          0.08,
          Math.atan2(point.y, point.x),
        );
      }
    }

    // 三条叶脉/花瓣脉，沿 u 方向连续排布。
    const veinLines = 3;
    const perLine = Math.max(
      4,
      Math.round(config.veinPerPetal / veinLines),
    );

    for (let line = 0; line < veinLines; line += 1) {
      const centerV = -0.58 + line * 0.58;

      for (let i = 0; i < perLine; i += 1) {
        const u = 0.08 + (i / Math.max(perLine - 1, 1)) * 0.86;
        const v = centerV + Math.sin(u * 5.0 + line) * 0.018;
        const point = pointOnPetal(u, v);
        add(
          point.x,
          point.y,
          point.z,
          point.color.clone().lerp(veinColor, 0.45),
          randomRange(random, 1.3, 2.6),
          FLOWER_PART.VEIN,
          randomRange(random, 2.2, 3.8),
          0.12,
          0.38,
          Math.atan2(point.y, point.x),
        );
      }
    }
  };

  config.petalsPerLayer.forEach((petalCount, layer) => {
    for (let p = 0; p < petalCount; p += 1) {
      const angle =
        (p / petalCount) * Math.PI * 2 +
        layer * 0.41 +
        randomRange(random, -0.04, 0.04);
      addPetal(angle, layer, config.petalLayers, p);
    }
  });

  // 花蕊：细长花丝 + 发光的anther（花药）。
  for (let s = 0; s < config.stamenCount; s += 1) {
    const angle = randomRange(random, 0, Math.PI * 2);
    const length =
      config.stamenLength * (0.62 + random() * 0.65);
    const lift = 0.06 + random() * 0.09;
    const bend = randomRange(random, 0.15, 0.42);
    const segments = 7 + Math.floor(random() * 5);

    for (let i = 0; i < segments; i += 1) {
      const t = i / Math.max(segments - 1, 1);
      const radial = length * t;
      const curve = Math.sin(t * Math.PI * 0.72) * bend;
      const x = Math.cos(angle) * radial;
      const y = Math.sin(angle) * radial;
      const z = lift + length * sinSafe(t * 0.95) * 0.5 - curve * 0.35;

      add(
        x,
        y,
        z,
        stamenColor.clone().lerp(antherColor, t * 0.45),
        randomRange(random, 1.1, 2.1),
        FLOWER_PART.STAMEN,
        randomRange(random, 1.5, 2.4),
        0,
        0.18,
        Math.atan2(y, x),
      );
    }

    const tipX = Math.cos(angle) * length;
    const tipY = Math.sin(angle) * length;
    const tipZ = lift + length * 0.5 - bend * 0.45;

    for (let a = 0; a < 3; a += 1) {
      add(
        tipX + randomRange(random, -0.018, 0.018),
        tipY + randomRange(random, -0.018, 0.018),
        tipZ + randomRange(random, 0.0, 0.05),
        antherColor,
        randomRange(random, 3.0, 5.4),
        FLOWER_PART.ANTHER,
        1,
        1,
        0.24,
        Math.atan2(tipY, tipX),
      );
    }
  }

  // 中心雌蕊/花心。
  for (let i = 0; i < 34; i += 1) {
    const angle = randomRange(random, 0, Math.PI * 2);
    const radius = Math.pow(random(), 0.7) * 0.09;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const z = 0.06 + random() * 0.08;
    add(
      x,
      y,
      z,
      stamenColor.clone().lerp(antherColor, random() * 0.6),
      randomRange(random, 1.6, 3.2),
      FLOWER_PART.PISTIL,
      1,
      0.35,
      0.22,
      Math.atan2(y, x),
    );
  }

  // 花茎：从花心向下延伸，带轻微弯曲。
  const stemSegments = 110;
  const stemCurveX = randomRange(random, -0.18, 0.18);
  const stemCurveZ = randomRange(random, -0.12, 0.12);

  for (let i = 0; i < stemSegments; i += 1) {
    const t = i / (stemSegments - 1);
    const sway = Math.sin(t * 4.2 + random() * 0.2) * 0.035 * t;
    const x = stemCurveX * t + sway;
    const z = stemCurveZ * t + Math.cos(t * 3.4) * 0.02 * t;
    const y = -0.02 - t * 1.65;
    add(
      x,
      y,
      z,
      stemColor.clone().lerp(leafColor, random() * 0.25),
      randomRange(random, 1.2, 2.0),
      FLOWER_PART.STEM,
      randomRange(random, 1.6, 2.5),
      0,
      0,
      1.5707963,
      false,
    );
  }

  // 叶片：两三片，沿花茎分布；叶脉单独发光。
  for (let leaf = 0; leaf < config.leaves; leaf += 1) {
    const sourceT = 0.28 + leaf * 0.24 + random() * 0.08;
    const baseX = stemCurveX * sourceT;
    const baseZ = stemCurveZ * sourceT;
    const baseY = -0.02 - sourceT * 1.65;
    const leafAngle = randomRange(random, 0, Math.PI * 2);
    const leafLength = randomRange(random, 0.34, 0.56);
    const leafWidth = randomRange(random, 0.12, 0.2);
    const cosL = Math.cos(leafAngle);
    const sinL = Math.sin(leafAngle);
    const leafPoints = 46;

    for (let i = 0; i < leafPoints; i += 1) {
      const u = random();
      const v = randomRange(random, -1, 1);
      const profile = Math.sin(u * Math.PI) * 0.9;
      const lateral = leafWidth * profile * v;
      const along = leafLength * u;
      const lift = Math.sin(u * Math.PI) * 0.06;
      const x = baseX + cosL * along - sinL * lateral;
      const y = baseY + sinL * along + cosL * lateral;
      const z = baseZ + lift;
      add(
        x,
        y,
        z,
        leafColor.clone().lerp(stemColor, random() * 0.2),
        randomRange(random, 1.1, 2.0),
        FLOWER_PART.LEAF,
        randomRange(random, 1.2, 2.0),
        0,
        0.1,
        Math.atan2(y, x),
        false,
      );
    }

    for (let i = 0; i < 9; i += 1) {
      const u = randomRange(random, 0.1, 0.9);
      const along = leafLength * u;
      const x = baseX + cosL * along;
      const y = baseY + sinL * along;
      const z = baseZ + Math.sin(u * Math.PI) * 0.06;
      add(
        x,
        y,
        z,
        leafColor.clone().lerp(antherColor, 0.2),
        randomRange(random, 0.9, 1.8),
        FLOWER_PART.LEAF_VEIN,
        2.4,
        0.1,
        0.4,
        Math.atan2(y, x),
        false,
      );
    }
  }

  return points;
}

function sinSafe(value: number): number {
  return Math.sin(Math.min(1, Math.max(0, value)) * Math.PI);
}

export interface FlowerInstance {
  species: FlowerSpecies;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  phase: number;
}

/** 屏幕尺度的花田布局：右侧一朵绝对主角，其余缩小成景深与陪衬。 */
export const FLOWER_INSTANCES: readonly FlowerInstance[] = [
  { species: 2, x: 1.85, y: 0.75, z: -0.15, scale: 0.92, rotation: -0.5, phase: 1.3 },
  { species: 0, x: -1.95, y: 0.9, z: 0.1, scale: 0.9, rotation: 0.7, phase: 2.1 },
  { species: 1, x: 1.45, y: -1.45, z: 0.4, scale: 0.72, rotation: 0.9, phase: 3.4 },
  { species: 3, x: -1.7, y: -1.25, z: -0.1, scale: 0.82, rotation: -0.4, phase: 4.2 },
  { species: 4, x: -2.75, y: -0.25, z: -0.65, scale: 0.62, rotation: 1.4, phase: 5.1 },
  { species: 2, x: 2.68, y: -0.35, z: 0.25, scale: 0.66, rotation: 2.2, phase: 0.6 },
  { species: 0, x: 0.5, y: -1.9, z: -0.45, scale: 0.7, rotation: -1.1, phase: 1.8 },
  { species: 1, x: -0.85, y: 1.68, z: -0.5, scale: 0.7, rotation: 0.4, phase: 2.7 },
  { species: 3, x: 2.22, y: 1.5, z: 0.15, scale: 0.68, rotation: -1.7, phase: 3.9 },
  { species: 4, x: 0.95, y: 0.95, z: -1.0, scale: 0.62, rotation: 0.9, phase: 4.8 },
  { species: 2, x: -0.45, y: -0.35, z: 0.9, scale: 0.64, rotation: -0.9, phase: 0.9 },
  { species: 4, x: 0.6, y: 0.04, z: 0.7, scale: 2.8, rotation: 0.2, phase: 0 },
];

export const FLOWER_SPECIES_COUNT = 5;
