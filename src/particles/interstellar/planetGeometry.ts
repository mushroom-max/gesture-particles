import { Color } from 'three';
import { createRandom, randomRange, type Random } from '../seededRandom';

export const SOLAR_PLANETS = [
  {
    id: 0,
    name: '太阳',
    radius: 0.62,
    orbitRadius: 0,
    orbitSpeed: 0,
    height: 0,
    z: 0,
    tiltX: 0.1,
    tiltZ: 0,
    colors: ['#fff3c4', '#ffc45e', '#ff8a3d'],
    kind: 'sun',
  },
  {
    id: 1,
    name: '水星',
    radius: 0.15,
    orbitRadius: 1.9,
    orbitSpeed: 0.2,
    height: 0.55,
    z: -0.3,
    tiltX: 0.08,
    tiltZ: 0.1,
    colors: ['#8b8278', '#c4b8a7', '#5d554e'],
    kind: 'mercury',
  },
  {
    id: 2,
    name: '金星',
    radius: 0.21,
    orbitRadius: 2.35,
    orbitSpeed: 0.14,
    height: -0.55,
    z: 0.4,
    tiltX: -0.1,
    tiltZ: 0.2,
    colors: ['#e8d29b', '#f7e8bd', '#b78c52'],
    kind: 'venus',
  },
  {
    id: 3,
    name: '地球',
    radius: 0.3,
    orbitRadius: 2.85,
    orbitSpeed: 0.1,
    height: 0.2,
    z: -0.6,
    tiltX: 0.18,
    tiltZ: -0.2,
    colors: ['#2f6fa8', '#6fa46a', '#f2f4e8'],
    kind: 'earth',
  },
  {
    id: 4,
    name: '火星',
    radius: 0.22,
    orbitRadius: 3.35,
    orbitSpeed: 0.075,
    height: -0.35,
    z: 0.7,
    tiltX: -0.16,
    tiltZ: 0.1,
    colors: ['#a94e32', '#d37a4d', '#e8c7aa'],
    kind: 'mars',
  },
  {
    id: 5,
    name: '木星',
    radius: 0.46,
    orbitRadius: 4.1,
    orbitSpeed: 0.045,
    height: 0.65,
    z: -1.2,
    tiltX: 0.1,
    tiltZ: -0.3,
    colors: ['#d8b98e', '#f0ddc2', '#9b6548', '#c47b58'],
    kind: 'jupiter',
  },
  {
    id: 6,
    name: '土星',
    radius: 0.98,
    orbitRadius: 2.8,
    orbitSpeed: 0.026,
    height: -0.1,
    z: 1.0,
    tiltX: 0.48,
    tiltZ: 0.2,
    colors: ['#d7c08e', '#f1e2bc', '#a98b5f'],
    kind: 'saturn',
  },
  {
    id: 7,
    name: '天王星',
    radius: 0.34,
    orbitRadius: 4.95,
    orbitSpeed: 0.024,
    height: 0.85,
    z: -1.8,
    tiltX: 0.45,
    tiltZ: 0.1,
    colors: ['#8fd8da', '#c7f1ea', '#5a9fa8'],
    kind: 'uranus',
  },
  {
    id: 8,
    name: '海王星',
    radius: 0.32,
    orbitRadius: 5.3,
    orbitSpeed: 0.019,
    height: -0.9,
    z: -2.2,
    tiltX: 0.2,
    tiltZ: -0.15,
    colors: ['#3b5ea8', '#6f8fd6', '#263d75'],
    kind: 'neptune',
  },
] as const;

export interface PlanetPoint {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  size: number;
  detail: number;
  spark: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  orbitHeight: number;
  orbitZ: number;
  planetRadius: number;
  tiltX: number;
  tiltZ: number;
  planetId: number;
  atmosphere: number;
  ring: number;
  trail: number;
  trailOffset: number;
  seed: number;
}

const PLANET_COUNTS: Record<string, number> = {
  sun: 3000,
  mercury: 1300,
  venus: 1800,
  earth: 3600,
  mars: 1700,
  jupiter: 6000,
  saturn: 3400,
  uranus: 1800,
  neptune: 1800,
};

function hash3(x: number, y: number, z: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;

  return y0 + (y1 - y0) * uz;
}

function fbm3(x: number, y: number, z: number): number {
  let value = 0;
  let amplitude = 0.5;

  for (let i = 0; i < 4; i += 1) {
    value += noise3(x, y, z) * amplitude;
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
    amplitude *= 0.5;
  }

  return value;
}

function planetColor(
  kind: string,
  x: number,
  y: number,
  z: number,
  colors: readonly string[],
  random: Random,
): { color: Color; detail: number } {
  const palette = colors.map((hex) => new Color(hex));
  let color = palette[0].clone();
  let detail = 0.08;

  if (kind === 'earth') {
    const land = fbm3(x * 2.4 + 4.2, y * 2.4, z * 2.4 - 1.1);
    const clouds = fbm3(x * 5.5 - 2.2, y * 5.5 + 1.4, z * 5.5);
    color = land > 0.52 ? palette[1].clone() : palette[0].clone();
    color.lerp(new Color('#7c5b3f'), Math.max(0, land - 0.62) * 2.4);
    if (clouds > 0.62) {
      color.lerp(palette[2], Math.min(1, (clouds - 0.62) * 4.5));
      detail = 0.5;
    }
    if (Math.abs(y) > 0.88) {
      color.lerp(palette[2], 0.7);
    }
    detail = Math.max(detail, 0.22);
  } else if (kind === 'mars') {
    const noise = fbm3(x * 3.1, y * 3.1, z * 3.1);
    color = palette[0].clone().lerp(palette[1], noise);
    color.lerp(new Color('#53342a'), Math.max(0, noise - 0.6) * 2.0);
    if (Math.abs(y) > 0.82) {
      color.lerp(palette[2], 0.8);
    }
    detail = 0.2 + noise * 0.28;
  } else if (kind === 'jupiter') {
    const bands = Math.sin(y * 19.0 + fbm3(x * 1.8, y * 1.8, z * 1.8) * 5.0);
    color = palette[0].clone().lerp(palette[1], bands * 0.5 + 0.5);
    color.lerp(palette[2], Math.max(0, -bands) * 0.45);
    color.lerp(palette[3], Math.max(0, bands) * 0.32);

    // 大红斑。
    const spot = Math.hypot(x + 0.35, (y + 0.18) * 1.4, z - 0.6);
    if (spot < 0.32) {
      color.lerp(new Color('#bd4f3c'), (1 - spot / 0.32) * 0.9);
      detail = 0.55;
    }
    detail = Math.max(detail, 0.24);
  } else if (kind === 'saturn') {
    const bands = Math.sin(y * 15.0 + fbm3(x * 2.0, y * 2.0, z * 2.0) * 3.0);
    color = palette[0].clone().lerp(palette[1], bands * 0.4 + 0.5);
    color.lerp(palette[2], Math.max(0, -bands) * 0.35);
    detail = 0.2;
  } else if (kind === 'venus') {
    const clouds = fbm3(x * 2.7, y * 2.7, z * 2.7);
    color = palette[0].clone().lerp(palette[1], clouds * 0.8);
    color.lerp(palette[2], Math.max(0, clouds - 0.55) * 1.6);
    detail = 0.18;
  } else if (kind === 'mercury') {
    const craters = fbm3(x * 4.2, y * 4.2, z * 4.2);
    color = palette[0].clone().lerp(palette[1], craters);
    color.lerp(palette[2], Math.max(0, 0.6 - craters) * 0.8);
    detail = 0.12;
  } else if (kind === 'sun') {
    const cells = fbm3(x * 3.4, y * 3.4, z * 3.4);
    color = palette[1].clone().lerp(palette[0], cells * 1.2);
    color.lerp(palette[2], Math.max(0, 0.45 - cells) * 1.5);
    color.multiplyScalar(1.5);
    detail = 0.1;
  } else if (kind === 'uranus') {
    color = palette[0].clone().lerp(palette[1], y * 0.3 + 0.4);
    detail = 0.16;
  } else {
    color = palette[0].clone().lerp(palette[1], fbm3(x * 3.0, y * 3.0, z * 3.0));
    detail = 0.18;
  }

  color.lerp(palette[0], random() * 0.08);

  if (kind !== 'sun') {
    color.offsetHSL(0, 0.14, 0.01);
  }

  return { color, detail };
}

function addSphere(
  points: PlanetPoint[],
  planet: (typeof SOLAR_PLANETS)[number],
  count: number,
  orbitAngle: number,
  random: Random,
): void {
  for (let i = 0; i < count; i += 1) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const phi = i * 2.399963229728653;
    const x = Math.cos(phi) * radius;
    const z = Math.sin(phi) * radius;
    // 一部分粒子填充球体内部，避免均匀球面在投影中心显得空。
    const fill = random() < 0.46 ? Math.cbrt(random()) : 1;
    const { color, detail } = planetColor(
      planet.kind,
      x,
      y,
      z,
      planet.colors,
      random,
    );
    const surfaceDetail = random() < 0.18 ? 0.52 : detail;

    points.push({
      x: x * fill,
      y: y * fill,
      z: z * fill,
      r: color.r,
      g: color.g,
      b: color.b,
      size: planet.kind === 'sun'
        ? randomRange(random, 2.0, 4.4)
        : randomRange(random, 1.6, 3.2),
      detail: surfaceDetail,
      spark: planet.kind === 'sun' && random() < 0.08 ? 0.7 : 0,
      orbitRadius: planet.orbitRadius,
      orbitAngle,
      orbitSpeed: planet.orbitSpeed,
      orbitHeight: planet.height,
      orbitZ: planet.z,
      planetRadius: planet.radius,
      tiltX: planet.tiltX,
      tiltZ: planet.tiltZ,
      planetId: planet.id,
      atmosphere: 0,
      ring: 0,
      trail: 0,
      trailOffset: 0,
      seed: random(),
    });
  }

  // 大气/日冕：稍大、更淡的粒子，叠加在球体边缘。
  const atmoCount = Math.max(60, Math.round(count * 0.2));

  for (let i = 0; i < atmoCount; i += 1) {
    const y = randomRange(random, -1, 1);
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const phi = randomRange(random, 0, Math.PI * 2);
    const x = Math.cos(phi) * radius;
    const z = Math.sin(phi) * radius;
    const palette = planet.colors;
    const color = new Color(palette[palette.length - 1]).lerp(
      new Color(palette[0]),
      random() * 0.5,
    );
    color.multiplyScalar(planet.kind === 'sun' ? 1.7 : 1.15);

    points.push({
      x: x * 1.06,
      y: y * 1.06,
      z: z * 1.06,
      r: color.r,
      g: color.g,
      b: color.b,
      size: randomRange(random, 3.0, 5.6),
      detail: 0.18,
      spark: random() * 0.2,
      orbitRadius: planet.orbitRadius,
      orbitAngle,
      orbitSpeed: planet.orbitSpeed,
      orbitHeight: planet.height,
      orbitZ: planet.z,
      planetRadius: planet.radius,
      tiltX: planet.tiltX,
      tiltZ: planet.tiltZ,
      planetId: planet.id,
      atmosphere: 1,
      ring: 0,
      trail: 0,
      trailOffset: 0,
      seed: random(),
    });
  }
}

function addSaturnRings(
  points: PlanetPoint[],
  planet: (typeof SOLAR_PLANETS)[number],
  count: number,
  orbitAngle: number,
  random: Random,
): void {
  for (let i = 0; i < count; i += 1) {
    const radius = randomRange(random, 1.18, 2.0);
    const gap =
      Math.abs(radius - 1.72) < 0.035 ||
      Math.abs(radius - 1.98) < 0.025 ||
      Math.abs(radius - 2.15) < 0.018;

    if (gap) {
      continue;
    }

    const angle = randomRange(random, 0, Math.PI * 2);
    const color = new Color('#dff4f0').lerp(
      new Color('#fff7dc'),
      random() * 0.55,
    );
    color.lerp(new Color('#8fa9b8'), random() * 0.2);

    points.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: randomRange(random, -0.012, 0.012),
      r: color.r,
      g: color.g,
      b: color.b,
      size: randomRange(random, 1.7, 3.2),
      detail: 0.12,
      spark: 0,
      orbitRadius: planet.orbitRadius,
      orbitAngle,
      orbitSpeed: planet.orbitSpeed,
      orbitHeight: planet.height,
      orbitZ: planet.z,
      planetRadius: planet.radius,
      tiltX: planet.tiltX,
      tiltZ: planet.tiltZ,
      planetId: planet.id,
      atmosphere: 0,
      ring: 1,
      trail: 0,
      trailOffset: 0,
      seed: random(),
    });
  }
}

function addOrbitTrail(
  points: PlanetPoint[],
  planet: (typeof SOLAR_PLANETS)[number],
  count: number,
  orbitAngle: number,
  random: Random,
): void {
  if (planet.orbitRadius <= 0) {
    return;
  }

  const color = new Color(planet.colors[0]).lerp(
    new Color('#9fb9d8'),
    0.55,
  );

  for (let i = 0; i < count; i += 1) {
    points.push({
      x: 0,
      y: 0,
      z: 0,
      r: color.r,
      g: color.g,
      b: color.b,
      size: randomRange(random, 0.8, 1.8),
      detail: 0,
      spark: 0,
      orbitRadius: planet.orbitRadius,
      orbitAngle,
      orbitSpeed: planet.orbitSpeed,
      orbitHeight: planet.height,
      orbitZ: planet.z,
      planetRadius: planet.radius,
      tiltX: planet.tiltX,
      tiltZ: planet.tiltZ,
      planetId: planet.id,
      atmosphere: 0,
      ring: 0,
      trail: 1,
      trailOffset: (i / count) * Math.PI * 2,
      seed: random(),
    });
  }
}

function addAsteroidBelt(
  points: PlanetPoint[],
  count: number,
  random: Random,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = randomRange(random, 0, Math.PI * 2);
    const radius = randomRange(random, 3.58, 3.86);
    const color = new Color('#8b7b66').lerp(
      new Color('#c7ac83'),
      random(),
    );
    color.lerp(new Color('#4f5f70'), random() * 0.3);

    points.push({
      x: randomRange(random, -0.04, 0.04),
      y: randomRange(random, -0.04, 0.04),
      z: randomRange(random, -0.04, 0.04),
      r: color.r,
      g: color.g,
      b: color.b,
      size: randomRange(random, 0.8, 1.8),
      detail: 0.05,
      spark: 0,
      orbitRadius: radius,
      orbitAngle: angle,
      orbitSpeed: 0.07,
      orbitHeight: -0.1,
      orbitZ: 0.1,
      planetRadius: 0.02,
      tiltX: 0,
      tiltZ: 0,
      planetId: 9,
      atmosphere: 0,
      ring: 0,
      trail: 0,
      trailOffset: 0,
      seed: random(),
    });
  }
}

export function buildSolarSystem(
  density = 1,
): PlanetPoint[] {
  const random = createRandom(0x2e6bd1);
  const points: PlanetPoint[] = [];

  for (const planet of SOLAR_PLANETS) {
    const baseCount = PLANET_COUNTS[planet.kind] ?? 1000;
    const count = Math.max(80, Math.round(baseCount * density));
    const orbitAngle = randomRange(random, 0, Math.PI * 2);
    addSphere(points, planet, count, orbitAngle, random);
    addOrbitTrail(points, planet, 130, orbitAngle, random);

    if (planet.kind === 'saturn') {
      addSaturnRings(
        points,
        planet,
        Math.max(200, Math.round(3200 * density)),
        orbitAngle,
        random,
      );
    }
  }

  addAsteroidBelt(
    points,
    Math.max(300, Math.round(1800 * density)),
    random,
  );

  return points;
}
