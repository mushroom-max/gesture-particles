import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import dustFragment from './shaders/revivalDust.frag.glsl?raw';
import dustVertex from './shaders/revivalDust.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

// 挥手光尘使用固定池，死亡粒子由后续发射覆盖复用。
const BASE_POOL_SIZE = 700;

export class RevivalDustLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly random = createRandom(0x1f8a4c);
  private readonly density: number;
  private readonly poolSize: number;

  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly lives: Float32Array;
  private readonly lifeRates: Float32Array;
  private readonly sizes: Float32Array;
  private readonly seeds: Float32Array;
  private readonly tints: Float32Array;

  private readonly positionAttribute: BufferAttribute;
  private readonly lifeAttribute: BufferAttribute;
  private readonly sizeAttribute: BufferAttribute;
  private readonly seedAttribute: BufferAttribute;
  private readonly tintAttribute: BufferAttribute;

  private cursor = 0;
  private accumulator = 0;

  constructor(pixelRatio: number, density = 1) {
    this.density = density;
    this.poolSize = scaledCount(BASE_POOL_SIZE, density, 160);
    this.positions = new Float32Array(this.poolSize * 3);
    this.velocities = new Float32Array(this.poolSize * 3);
    this.lives = new Float32Array(this.poolSize);
    this.lifeRates = new Float32Array(this.poolSize);
    this.sizes = new Float32Array(this.poolSize);
    this.seeds = new Float32Array(this.poolSize);
    this.tints = new Float32Array(this.poolSize);

    this.geometry = new BufferGeometry();
    this.positionAttribute = new BufferAttribute(this.positions, 3);
    this.lifeAttribute = new BufferAttribute(this.lives, 1);
    this.sizeAttribute = new BufferAttribute(this.sizes, 1);
    this.seedAttribute = new BufferAttribute(this.seeds, 1);
    this.tintAttribute = new BufferAttribute(this.tints, 1);

    this.positionAttribute.setUsage(DynamicDrawUsage);
    this.lifeAttribute.setUsage(DynamicDrawUsage);

    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setAttribute('aLife', this.lifeAttribute);
    this.geometry.setAttribute('aSize', this.sizeAttribute);
    this.geometry.setAttribute('aSeed', this.seedAttribute);
    this.geometry.setAttribute('aTint', this.tintAttribute);

    this.material = new ShaderMaterial({
      ...composeParticleShaders(dustVertex, dustFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uPixelRatio: { value: pixelRatio },
        uGreen: { value: new Color('#6f9c7c') },
        uCream: { value: new Color('#efe8d6') },
        uGold: { value: new Color('#e8c98c') },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 20;
  }

  update(context: FieldContext): void {
    const speed = context.focusVelocity.length();

    if (context.focusActive && speed > 0.08) {
      const rate = 3 + Math.min(speed, 3) * 8;
      this.accumulator += rate * context.delta;
      const spawnCount = Math.min(4, Math.floor(this.accumulator));
      this.accumulator -= spawnCount;

      for (let i = 0; i < spawnCount; i += 1) {
        const angle = randomRange(this.random, 0, Math.PI * 2);
        const radius = Math.sqrt(this.random()) * 0.035;

        this.spawn(
          context.focus.x + Math.cos(angle) * radius,
          context.focus.y + Math.sin(angle) * radius,
          context.focus.z + randomRange(this.random, -0.08, 0.08),
          randomRange(this.random, -0.04, 0.04),
          randomRange(this.random, 0.04, 0.16),
          randomRange(this.random, 1.4, 2.8),
          randomRange(this.random, 2.4, 5.6),
        );
      }
    } else {
      this.accumulator = 0;
    }

    for (let i = 0; i < this.poolSize; i += 1) {
      if (this.lives[i] <= 0) {
        continue;
      }

      this.lives[i] -= context.delta * this.lifeRates[i];
      if (this.lives[i] <= 0) {
        this.lives[i] = 0;
        continue;
      }

      const index = i * 3;
      this.positions[index] += this.velocities[index] * context.delta;
      this.positions[index + 1] +=
        this.velocities[index + 1] * context.delta;
      this.positions[index + 2] +=
        this.velocities[index + 2] * context.delta;

      const damping = Math.exp(-0.5 * context.delta);
      this.velocities[index] *= damping;
      this.velocities[index + 1] *= damping;
      this.velocities[index + 2] *= damping;
    }

    this.positionAttribute.needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.seedAttribute.needsUpdate = true;
    this.tintAttribute.needsUpdate = true;
  }

  /** 张手/前推时的花粉爆发：围绕手部焦点向上散开。 */
  burst(center: Vector3, amount = 90): void {
    const count = scaledCount(amount, this.density, 24);

    for (let i = 0; i < count; i += 1) {
      const angle = randomRange(this.random, 0, Math.PI * 2);
      const radius = Math.sqrt(this.random()) * 0.42;
      const speed = randomRange(this.random, 0.12, 0.55);

      this.spawn(
        center.x + Math.cos(angle) * radius,
        center.y + Math.sin(angle) * radius * 0.7,
        center.z + randomRange(this.random, -0.2, 0.2),
        Math.cos(angle) * speed,
        Math.sin(angle) * speed * 0.6 + randomRange(this.random, 0.08, 0.3),
        randomRange(this.random, 1.4, 3.0),
        randomRange(this.random, 2.2, 5.8),
      );
    }
  }

  emitPath(center: Vector3, velocity: Vector3, speed: number): void {
    const planar = Math.hypot(velocity.x, velocity.y);
    if (planar < 1e-4) {
      return;
    }

    const dirX = velocity.x / planar;
    const dirY = velocity.y / planar;
    const perpX = -dirY;
    const perpY = dirX;
    const pathLength = Math.min(2.0, 1.0 + speed * 0.12);
    const count = scaledCount(44, this.density, 10);

    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1) - 0.5;
      const jitter = randomRange(this.random, -0.08, 0.08);

      this.spawn(
        center.x + dirX * t * pathLength + perpX * jitter,
        center.y + dirY * t * pathLength + perpY * jitter,
        center.z + randomRange(this.random, -0.12, 0.12),
        randomRange(this.random, -0.035, 0.035),
        randomRange(this.random, 0.05, 0.2),
        randomRange(this.random, 1.6, 3.2),
        randomRange(this.random, 2.6, 6),
      );
    }
  }

  clear(): void {
    this.lives.fill(0);
    this.velocities.fill(0);
    this.accumulator = 0;
    this.lifeAttribute.needsUpdate = true;
  }

  resize(_aspect: number, pixelRatio: number): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
  ): void {
    const index = this.cursor % this.poolSize;
    const attrIndex = index * 3;
    this.cursor += 1;

    this.positions[attrIndex] = x;
    this.positions[attrIndex + 1] = y;
    this.positions[attrIndex + 2] = z;
    this.velocities[attrIndex] = vx;
    this.velocities[attrIndex + 1] = vy;
    this.velocities[attrIndex + 2] = 0;
    this.lives[index] = 1;
    this.lifeRates[index] = 1 / life;
    this.sizes[index] = size;
    this.seeds[index] = this.random();
    this.tints[index] = randomRange(this.random, 0.2, 1);
  }
}
