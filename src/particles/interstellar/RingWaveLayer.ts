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
import ringWaveFragment from './shaders/ringWave.frag.glsl?raw';
import ringWaveVertex from './shaders/ringWave.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

// 固定对象池：发射只写游标位置，生命结束或覆盖旧粒子时复用，不在事件里 new。
const BASE_POOL_SIZE = 420;
const BASE_EMIT_COUNT = 240;

export class RingWaveLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly random = createRandom(0x4f2c91);
  private readonly poolSize: number;
  private readonly emitCount: number;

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

  constructor(pixelRatio: number, density = 1) {
    this.poolSize = scaledCount(BASE_POOL_SIZE, density, 90);
    this.emitCount = Math.min(
      this.poolSize,
      scaledCount(BASE_EMIT_COUNT, density, 48),
    );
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
      ...composeParticleShaders(ringWaveVertex, ringWaveFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uPixelRatio: { value: pixelRatio },
        uBlue: { value: new Color('#2b4673') },
        uPurple: { value: new Color('#7a5fae') },
        uCyan: { value: new Color('#4bd6dd') },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 9;
  }

  emit(center: Vector3): void {
    const count = this.emitCount;

    for (let i = 0; i < count; i += 1) {
      const index = this.cursor % this.poolSize;
      const offset = index * 3;
      this.cursor += 1;

      const angle = randomRange(this.random, 0, Math.PI * 2);
      const radius = randomRange(this.random, 3.0, 3.6);
      const speed = randomRange(this.random, 1.2, 2.2);

      this.positions[offset] = center.x + Math.cos(angle) * radius;
      this.positions[offset + 1] = center.y + Math.sin(angle) * radius * 0.75;
      this.positions[offset + 2] =
        center.z + randomRange(this.random, -0.15, 0.15);
      this.velocities[offset] =
        Math.cos(angle) * speed +
        randomRange(this.random, -0.18, 0.18);
      this.velocities[offset + 1] =
        Math.sin(angle) * speed * 0.75 +
        randomRange(this.random, -0.18, 0.18);
      this.velocities[offset + 2] = randomRange(this.random, -0.08, 0.08);
      this.lives[index] = 1;
      this.lifeRates[index] = 1 / randomRange(this.random, 1.4, 2.4);
      this.sizes[index] = randomRange(this.random, 3, 7);
      this.seeds[index] = this.random();
      this.tints[index] = randomRange(this.random, 0, 1);
    }

    this.positionAttribute.needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.seedAttribute.needsUpdate = true;
    this.tintAttribute.needsUpdate = true;
  }

  update(context: FieldContext): void {
    for (let i = 0; i < this.poolSize; i += 1) {
      if (this.lives[i] <= 0) {
        continue;
      }

      this.lives[i] -= context.delta * this.lifeRates[i];
      if (this.lives[i] <= 0) {
        this.lives[i] = 0;
        continue;
      }

      const offset = i * 3;
      this.positions[offset] += this.velocities[offset] * context.delta;
      this.positions[offset + 1] +=
        this.velocities[offset + 1] * context.delta;
      this.positions[offset + 2] +=
        this.velocities[offset + 2] * context.delta;

      const damping = Math.exp(-0.4 * context.delta);
      this.velocities[offset] *= damping;
      this.velocities[offset + 1] *= damping;
      this.velocities[offset + 2] *= damping;
    }

    this.positionAttribute.needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
  }

  clear(): void {
    this.lives.fill(0);
    this.velocities.fill(0);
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
