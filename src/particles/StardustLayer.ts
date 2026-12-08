import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Points,
  ShaderMaterial,
  Vector2,
} from 'three';
import {
  createRandom,
  randomGaussian,
  randomRange,
  type Random,
} from './seededRandom';
import stardustFragment from './shaders/stardust.frag.glsl?raw';
import stardustVertex from './shaders/stardust.vert.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from './types';
import { scaledCount } from '../utils/math';
import { composeParticleShaders, particleUniforms } from './particleEffects';

export interface StardustTierConfig {
  id: string;
  count: number;
  zMin: number;
  zMax: number;
  sizeMin: number;
  sizeMax: number;
  opacity: number;
  driftMin: number;
  driftMax: number;
  speedMin: number;
  speedMax: number;
  colorA: string;
  colorB: string;
  depthFactor: number;
  clusters: number;
  clusterSpread: number;
}

interface TierRuntime {
  points: Points;
  material: ShaderMaterial;
}

export const DEFAULT_STARDUST_TIERS: readonly StardustTierConfig[] = [
  {
    id: 'far',
    count: 2200,
    zMin: -4.8,
    zMax: -2.2,
    sizeMin: 0.9,
    sizeMax: 1.7,
    opacity: 0.13,
    driftMin: 0.006,
    driftMax: 0.018,
    speedMin: 0.025,
    speedMax: 0.08,
    colorA: '#5f78a3',
    colorB: '#9eb4d8',
    depthFactor: 0.22,
    clusters: 6,
    clusterSpread: 0.32,
  },
  {
    id: 'mid',
    count: 820,
    zMin: -2.2,
    zMax: -0.1,
    sizeMin: 1.2,
    sizeMax: 2.3,
    opacity: 0.23,
    driftMin: 0.012,
    driftMax: 0.032,
    speedMin: 0.05,
    speedMax: 0.13,
    colorA: '#8d9bb5',
    colorB: '#d4b98f',
    depthFactor: 0.52,
    clusters: 4,
    clusterSpread: 0.28,
  },
  {
    id: 'near',
    count: 260,
    zMin: -0.1,
    zMax: 1.5,
    sizeMin: 1.9,
    sizeMax: 3.5,
    opacity: 0.4,
    driftMin: 0.02,
    driftMax: 0.05,
    speedMin: 0.08,
    speedMax: 0.18,
    colorA: '#e6b87a',
    colorB: '#9ebbe8',
    depthFactor: 0.95,
    clusters: 2,
    clusterSpread: 0.22,
  },
];

/**
 * 近、中、远三档星尘。
 * 远景数量多、尺寸小、亮度低、漂移慢；近景数量少、尺寸大、亮度高。
 */
export class StardustLayer implements ParticleLayer {
  readonly object = new Group();
  private readonly tiers: TierRuntime[] = [];
  private readonly parallax = new Vector2();
  private readonly aspect: number;

  constructor(
    view: {
      aspect: number;
      tanHalfFov: number;
      cameraZ: number;
      density?: number;
      backgroundDensity?: number;
      farDensity?: number;
    },
    pixelRatio: number,
    seed = 0x51a7d3,
    tiers: readonly StardustTierConfig[] = DEFAULT_STARDUST_TIERS,
  ) {
    this.aspect = view.aspect;
    const random = createRandom(seed);
    const density = view.density ?? 1;

    tiers.forEach((tier) => {
      const runtime = this.createTier(
        tier,
        view,
        random,
        pixelRatio,
        density,
      );
      this.tiers.push(runtime);
      this.object.add(runtime.points);
    });
  }

  update(context: FieldContext): void {
    this.parallax.copy(context.parallax);

    for (const tier of this.tiers) {
      tier.material.uniforms.uTime.value = context.time;
      tier.material.uniforms.uParallax.value.copy(this.parallax);
    }
  }

  resize(aspect: number, pixelRatio: number): void {
    for (const tier of this.tiers) {
      tier.material.uniforms.uAspect.value = aspect;
      tier.material.uniforms.uPixelRatio.value = pixelRatio;
    }
  }

  dispose(): void {
    for (const tier of this.tiers) {
      tier.points.geometry.dispose();
      tier.material.dispose();
    }
    this.object.removeFromParent();
  }

  private createTier(
    tier: StardustTierConfig,
    view: {
      tanHalfFov: number;
      cameraZ: number;
      backgroundDensity?: number;
      farDensity?: number;
    },
    random: Random,
    pixelRatio: number,
    density: number,
  ): TierRuntime {
    const tierDensity = tier.id === 'far'
      ? view.farDensity ?? density
      : tier.id === 'mid'
        ? view.backgroundDensity ?? density
        : density;
    const count = scaledCount(tier.count, tierDensity, 12);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const drifts = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorMixes = new Float32Array(count);

    const clusterCenters = Array.from({ length: tier.clusters }, () => ({
      x: randomRange(random, -1.15, 1.15),
      y: randomRange(random, -0.9, 0.9),
    }));

    for (let i = 0; i < count; i += 1) {
      const cluster =
        random() < 0.74
          ? clusterCenters[Math.floor(random() * clusterCenters.length)]
          : null;

      const nx = cluster
        ? cluster.x + randomGaussian(random) * tier.clusterSpread
        : randomRange(random, -1.25, 1.25);
      const ny = cluster
        ? cluster.y + randomGaussian(random) * tier.clusterSpread * 0.8
        : randomRange(random, -0.95, 0.95);

      positions[i * 3] = nx;
      positions[i * 3 + 1] = ny;
      positions[i * 3 + 2] = randomRange(random, tier.zMin, tier.zMax);

      sizes[i] = randomRange(random, tier.sizeMin, tier.sizeMax);
      phases[i] = randomRange(random, 0, Math.PI * 2);
      speeds[i] = randomRange(random, tier.speedMin, tier.speedMax);
      drifts[i] = randomRange(random, tier.driftMin, tier.driftMax);
      seeds[i] = randomRange(random, 0, 1);
      colorMixes[i] = randomRange(random, 0, 1);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new Float32BufferAttribute(speeds, 1));
    geometry.setAttribute('aDrift', new Float32BufferAttribute(drifts, 1));
    geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    geometry.setAttribute(
      'aColorMix',
      new Float32BufferAttribute(colorMixes, 1),
    );

    const material = new ShaderMaterial({
      ...composeParticleShaders(stardustVertex, stardustFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uAspect: { value: this.aspect },
        uTanHalfFov: { value: view.tanHalfFov },
        uCameraZ: { value: view.cameraZ },
        uDepthFactor: { value: tier.depthFactor },
        uParallax: { value: new Vector2() },
        uColorA: { value: new Color(tier.colorA) },
        uColorB: { value: new Color(tier.colorB) },
        uOpacity: { value: tier.opacity },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = tier.id === 'far' ? 2 : tier.id === 'mid' ? 3 : 4;
    points.name = `stardust-${tier.id}`;

    return { points, material };
  }
}
