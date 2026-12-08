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
import { composeParticleShaders, particleUniforms } from './particleEffects';
import { createRandom, randomRange, type Random } from './seededRandom';
import burstFragment from './shaders/burst.frag.glsl?raw';
import burstVertex from './shaders/burst.vert.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from './types';

const POOL_SIZE = 480;

export type BurstType = 'fist' | 'open';

export class BurstLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly random: Random = createRandom(0x3ec92b);

  private readonly positions = new Float32Array(POOL_SIZE * 3);
  private readonly velocities = new Float32Array(POOL_SIZE * 3);
  private readonly origins = new Float32Array(POOL_SIZE * 3);
  private readonly radii = new Float32Array(POOL_SIZE);
  private readonly ages = new Float32Array(POOL_SIZE);
  private readonly maxLives = new Float32Array(POOL_SIZE);
  private readonly lives = new Float32Array(POOL_SIZE);
  private readonly sizes = new Float32Array(POOL_SIZE);
  private readonly seeds = new Float32Array(POOL_SIZE);
  private readonly tints = new Float32Array(POOL_SIZE);

  private readonly positionAttribute: BufferAttribute;
  private readonly lifeAttribute: BufferAttribute;
  private readonly sizeAttribute: BufferAttribute;
  private readonly seedAttribute: BufferAttribute;
  private readonly tintAttribute: BufferAttribute;

  private cursor = 0;

  constructor(pixelRatio: number) {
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
      ...composeParticleShaders(burstVertex, burstFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uPixelRatio: { value: pixelRatio },
        uHotA: { value: new Color('#ffad5e') },
        uHotB: { value: new Color('#8fb8ff') },
        uCoolA: { value: new Color('#6c4fa8') },
        uCoolB: { value: new Color('#4a78b8') },
        uOpacity: { value: 0.58 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 30;
  }

  emit(origin: Vector3, type: BurstType): void {
    const count = type === 'open' ? 90 : 60;

    for (let i = 0; i < count; i += 1) {
      const index = this.cursor % POOL_SIZE;
      const positionIndex = index * 3;
      this.cursor += 1;

      const theta = this.random() * Math.PI * 2;
      const z = this.random() * 2 - 1;
      const planar = Math.sqrt(Math.max(0, 1 - z * z));
      const dirX = Math.cos(theta) * planar;
      const dirY = Math.sin(theta) * planar;
      const dirZ = z * 0.72;

      const speed = type === 'open'
        ? randomRange(this.random, 1.2, 3.2)
        : randomRange(this.random, 0.8, 2.2);

      const spawnRadius = randomRange(this.random, 0.01, 0.07);
      this.positions[positionIndex] = origin.x + dirX * spawnRadius;
      this.positions[positionIndex + 1] = origin.y + dirY * spawnRadius;
      this.positions[positionIndex + 2] = origin.z + dirZ * spawnRadius;

      this.origins[positionIndex] = origin.x;
      this.origins[positionIndex + 1] = origin.y;
      this.origins[positionIndex + 2] = origin.z;

      this.velocities[positionIndex] = dirX * speed;
      this.velocities[positionIndex + 1] = dirY * speed;
      this.velocities[positionIndex + 2] = dirZ * speed;

      this.radii[index] = type === 'open'
        ? randomRange(this.random, 0.65, 1.15)
        : randomRange(this.random, 0.4, 0.75);
      this.ages[index] = 0;
      this.maxLives[index] = type === 'open'
        ? randomRange(this.random, 1.3, 2)
        : randomRange(this.random, 1, 1.6);
      this.lives[index] = 1;
      this.sizes[index] = randomRange(this.random, 3, 6.2);
      this.seeds[index] = this.random();
      this.tints[index] = type === 'open'
        ? randomRange(this.random, 0.62, 1)
        : randomRange(this.random, 0, 0.38);
    }

    this.positionAttribute.needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.seedAttribute.needsUpdate = true;
    this.tintAttribute.needsUpdate = true;
  }

  update(context: FieldContext): void {
    const damping = Math.exp(-1.7 * context.delta);

    for (let i = 0; i < POOL_SIZE; i += 1) {
      if (this.lives[i] <= 0) {
        continue;
      }

      this.ages[i] += context.delta;
      const maxLife = this.maxLives[i];

      if (this.ages[i] >= maxLife) {
        this.lives[i] = 0;
        continue;
      }

      this.lives[i] = 1 - this.ages[i] / maxLife;

      const index = i * 3;
      const originX = this.origins[index];
      const originY = this.origins[index + 1];
      const originZ = this.origins[index + 2];

      // 后段轻微回弹，让爆开的光点不是单向飞散。
      if (this.ages[i] > maxLife * 0.42) {
        this.velocities[index] += (originX - this.positions[index]) * 0.6 * context.delta;
        this.velocities[index + 1] += (originY - this.positions[index + 1]) * 0.6 * context.delta;
        this.velocities[index + 2] += (originZ - this.positions[index + 2]) * 0.6 * context.delta;
      }

      this.velocities[index] *= damping;
      this.velocities[index + 1] *= damping;
      this.velocities[index + 2] *= damping;

      this.positions[index] += this.velocities[index] * context.delta;
      this.positions[index + 1] += this.velocities[index + 1] * context.delta;
      this.positions[index + 2] += this.velocities[index + 2] * context.delta;

      const dx = this.positions[index] - originX;
      const dy = this.positions[index + 1] - originY;
      const dz = this.positions[index + 2] - originZ;
      const radius = Math.hypot(dx, dy, dz);
      const maxRadius = this.radii[i];

      if (radius > maxRadius && radius > 1e-5) {
        const nx = dx / radius;
        const ny = dy / radius;
        const nz = dz / radius;

        this.positions[index] = originX + nx * maxRadius;
        this.positions[index + 1] = originY + ny * maxRadius;
        this.positions[index + 2] = originZ + nz * maxRadius;

        const vn =
          this.velocities[index] * nx +
          this.velocities[index + 1] * ny +
          this.velocities[index + 2] * nz;

        if (vn > 0) {
          const restitution = 1 + 0.38;
          this.velocities[index] -= restitution * vn * nx;
          this.velocities[index + 1] -= restitution * vn * ny;
          this.velocities[index + 2] -= restitution * vn * nz;
        }
      }
    }

    this.positionAttribute.needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
  }

  clear(): void {
    this.lives.fill(0);
    this.ages.fill(0);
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
}
