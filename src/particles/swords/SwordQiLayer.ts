import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { createInstancedQuad } from '../quadGeometry';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import qiFragment from './shaders/swordQi.frag.glsl?raw';
import qiVertex from './shaders/swordQi.vert.glsl?raw';

// 剑气/剑屑共用固定池，游标循环复用，不在挥手或张手时创建粒子对象。
const BASE_POOL_SIZE = 1800;
const MIN_TRAIL_SPEED = 0.22;

interface SwordQiSpawnInput {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  length: number;
  width: number;
  life: number;
  damping: number;
  tint: number;
}

export class SwordQiLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly random = createRandom(0x4b8f17);
  private readonly density: number;
  private readonly poolSize: number;

  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly directions: Float32Array;
  private readonly lengths: Float32Array;
  private readonly widths: Float32Array;
  private readonly lives: Float32Array;
  private readonly lifeRates: Float32Array;
  private readonly dampings: Float32Array;
  private readonly seeds: Float32Array;
  private readonly tints: Float32Array;

  private readonly positionAttribute: InstancedBufferAttribute;
  private readonly directionAttribute: InstancedBufferAttribute;
  private readonly lengthAttribute: InstancedBufferAttribute;
  private readonly widthAttribute: InstancedBufferAttribute;
  private readonly lifeAttribute: InstancedBufferAttribute;
  private readonly seedAttribute: InstancedBufferAttribute;
  private readonly tintAttribute: InstancedBufferAttribute;

  private cursor = 0;
  private accumulator = 0;
  private readonly spawnInput: SwordQiSpawnInput = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    dirX: 0,
    dirY: 0,
    length: 0,
    width: 0,
    life: 0,
    damping: 0,
    tint: 0,
  };

  constructor(density = 1) {
    this.density = density;
    this.poolSize = scaledCount(BASE_POOL_SIZE, density, 420);
    this.positions = new Float32Array(this.poolSize * 3);
    this.velocities = new Float32Array(this.poolSize * 3);
    this.directions = new Float32Array(this.poolSize * 2);
    this.lengths = new Float32Array(this.poolSize);
    this.widths = new Float32Array(this.poolSize);
    this.lives = new Float32Array(this.poolSize);
    this.lifeRates = new Float32Array(this.poolSize);
    this.dampings = new Float32Array(this.poolSize);
    this.seeds = new Float32Array(this.poolSize);
    this.tints = new Float32Array(this.poolSize);

    this.geometry = createInstancedQuad(this.poolSize);

    this.positionAttribute = new InstancedBufferAttribute(this.positions, 3);
    this.directionAttribute = new InstancedBufferAttribute(this.directions, 2);
    this.lengthAttribute = new InstancedBufferAttribute(this.lengths, 1);
    this.widthAttribute = new InstancedBufferAttribute(this.widths, 1);
    this.lifeAttribute = new InstancedBufferAttribute(this.lives, 1);
    this.seedAttribute = new InstancedBufferAttribute(this.seeds, 1);
    this.tintAttribute = new InstancedBufferAttribute(this.tints, 1);

    this.positionAttribute.setUsage(DynamicDrawUsage);
    this.lifeAttribute.setUsage(DynamicDrawUsage);

    this.geometry.setAttribute('aPosition', this.positionAttribute);
    this.geometry.setAttribute('aDir', this.directionAttribute);
    this.geometry.setAttribute('aLength', this.lengthAttribute);
    this.geometry.setAttribute('aWidth', this.widthAttribute);
    this.geometry.setAttribute('aLife', this.lifeAttribute);
    this.geometry.setAttribute('aSeed', this.seedAttribute);
    this.geometry.setAttribute('aTint', this.tintAttribute);

    this.material = new ShaderMaterial({
      vertexShader: qiVertex,
      fragmentShader: `${noise}\n${qiFragment}`,
      uniforms: {
        uCyan: { value: new Color('#6aa3ad') },
        uSilver: { value: new Color('#e7f2f3') },
        uGold: { value: new Color('#f0c473') },
        uOpacity: { value: 0.82 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 20;
  }

  update(context: FieldContext): void {
    const speed = context.focusVelocity.length();

    if (context.focusActive && speed > MIN_TRAIL_SPEED) {
      const speedNorm = Math.min(
        1,
        (speed - MIN_TRAIL_SPEED) / (5 - MIN_TRAIL_SPEED),
      );
      const rate = 22 + Math.min(speed, 6) * 70;
      this.accumulator += rate * context.delta;
      const spawnCount = Math.min(26, Math.floor(this.accumulator));
      this.accumulator -= spawnCount;

      for (let i = 0; i < spawnCount; i += 1) {
        this.spawnTrail(context, speedNorm);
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

      const damping = Math.exp(-this.dampings[i] * context.delta);
      this.velocities[index] *= damping;
      this.velocities[index + 1] *= damping;
      this.velocities[index + 2] *= damping;
    }

    this.positionAttribute.needsUpdate = true;
    this.lifeAttribute.needsUpdate = true;
    this.directionAttribute.needsUpdate = true;
    this.lengthAttribute.needsUpdate = true;
    this.widthAttribute.needsUpdate = true;
    this.seedAttribute.needsUpdate = true;
    this.tintAttribute.needsUpdate = true;
  }

  emitArc(center: Vector3, velocity: Vector3, speed: number): void {
    const planar = Math.hypot(velocity.x, velocity.y);

    if (planar < 1e-4) {
      return;
    }

    const forwardX = velocity.x / planar;
    const forwardY = velocity.y / planar;
    const perpX = -forwardY;
    const perpY = forwardX;
    const speedNorm = Math.min(1, speed / 5.5);
    const arcLength = 0.9 + speedNorm * 1.35;
    const bow = 0.32 + speedNorm * 0.38;
    const count = scaledCount(132 + speedNorm * 58, this.density, 36);

    for (let i = 0; i < count; i += 1) {
      const bias = this.random() + this.random() - 1;
      const t = 0.5 + bias * 0.48;
      const edge = Math.abs(bias);
      const curve = Math.sin((t - 0.5) * Math.PI);
      const jitter = randomRange(this.random, -1, 1) * (0.025 + edge * 0.16);

      const px =
        center.x +
        forwardX * (t - 0.5) * arcLength +
        perpX * curve * bow +
        perpX * jitter;
      const py =
        center.y +
        forwardY * (t - 0.5) * arcLength +
        perpY * curve * bow +
        perpY * jitter;

      const tangentX = forwardX * arcLength + perpX * Math.cos((t - 0.5) * Math.PI) * bow * Math.PI;
      const tangentY = forwardY * arcLength + perpY * Math.cos((t - 0.5) * Math.PI) * bow * Math.PI;
      const tangentLength = Math.hypot(tangentX, tangentY) || 1;
      const dirX = tangentX / tangentLength;
      const dirY = tangentY / tangentLength;

      const spread = 0.02 + edge * 0.08;
      const vx = dirX * randomRange(this.random, 0.12, 0.38) +
        randomRange(this.random, -spread, spread);
      const vy = dirY * randomRange(this.random, 0.12, 0.38) +
        randomRange(this.random, -spread, spread);

      const spawn = this.spawnInput;
      spawn.x = px;
      spawn.y = py;
      spawn.z = center.z + randomRange(this.random, -0.06, 0.06);
      spawn.vx = vx;
      spawn.vy = vy;
      spawn.dirX = dirX;
      spawn.dirY = dirY;
      spawn.length =
        (0.16 + 0.3 * (1 - edge)) *
        randomRange(this.random, 0.8, 1.35) *
        (0.75 + speedNorm * 0.6);
      spawn.width = randomRange(this.random, 0.006, 0.014) + edge * 0.004;
      spawn.life = randomRange(this.random, 0.35, 0.75);
      spawn.damping = 3.1;
      spawn.tint = 1 - edge * 0.82;
      this.spawnParticle(spawn);
    }
  }

  emitDebris(center: Vector3, ringRadius: number, baseCount = 44): void {
    const count = scaledCount(baseCount * 1.7, this.density, 18);

    for (let i = 0; i < count; i += 1) {
      const angle = randomRange(this.random, 0, Math.PI * 2);
      const radialX = Math.cos(angle);
      const radialY = Math.sin(angle);
      const tangentX = -radialY;
      const tangentY = radialX;
      const radius = ringRadius * randomRange(this.random, 0.82, 1.16) *
        (0.68 + this.random() * 0.5);

      const speed = randomRange(this.random, 0.18, 0.72);
      const vx =
        radialX * speed +
        tangentX * randomRange(this.random, -0.35, 0.35);
      const vy =
        radialY * speed +
        tangentY * randomRange(this.random, -0.35, 0.35);
      const velocityLength = Math.hypot(vx, vy) || 1;

      const spawn = this.spawnInput;
      spawn.x = center.x + radialX * radius;
      spawn.y = center.y + radialY * radius * 0.68;
      spawn.z = center.z + randomRange(this.random, -0.16, 0.16);
      spawn.vx = vx;
      spawn.vy = vy;
      spawn.dirX = vx / velocityLength;
      spawn.dirY = vy / velocityLength;
      spawn.length = randomRange(this.random, 0.06, 0.2);
      spawn.width = randomRange(this.random, 0.004, 0.009);
      spawn.life = randomRange(this.random, 1.1, 2.0);
      spawn.damping = 1.25;
      spawn.tint = randomRange(this.random, 0.82, 1);
      this.spawnParticle(spawn);
    }
  }

  clear(): void {
    this.lives.fill(0);
    this.velocities.fill(0);
    this.accumulator = 0;
    this.lifeAttribute.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }

  private spawnTrail(context: FieldContext, speedNorm: number): void {
    const velocity = context.focusVelocity;
    const planar = Math.hypot(velocity.x, velocity.y) || 1;
    const dirX = velocity.x / planar + randomRange(this.random, -0.12, 0.12);
    const dirY = velocity.y / planar + randomRange(this.random, -0.12, 0.12);
    const dirLength = Math.hypot(dirX, dirY) || 1;

    const lateral = randomRange(this.random, -0.035, 0.035);

    const spawn = this.spawnInput;
    spawn.x = context.focus.x + -dirY / dirLength * lateral;
    spawn.y = context.focus.y + dirX / dirLength * lateral;
    spawn.z = context.focus.z + randomRange(this.random, -0.05, 0.05);
    spawn.vx = velocity.x * 0.15 + randomRange(this.random, -0.1, 0.1);
    spawn.vy = velocity.y * 0.15 + randomRange(this.random, -0.1, 0.1);
    spawn.dirX = dirX / dirLength;
    spawn.dirY = dirY / dirLength;
    spawn.length =
      (0.1 + 0.42 * speedNorm) *
      randomRange(this.random, 0.76, 1.2);
    spawn.width = (0.022 + (0.006 - 0.022) * speedNorm) *
      randomRange(this.random, 0.8, 1.2);
    spawn.life = randomRange(this.random, 0.35, 0.72);
    spawn.damping = 3.2;
    spawn.tint = randomRange(this.random, 0.35, 0.95);
    this.spawnParticle(spawn);
  }

  private spawnParticle(input: SwordQiSpawnInput): void {
    const index = this.cursor % this.poolSize;
    const attrIndex = index * 3;
    this.cursor += 1;

    this.positions[attrIndex] = input.x;
    this.positions[attrIndex + 1] = input.y;
    this.positions[attrIndex + 2] = input.z;
    this.velocities[attrIndex] = input.vx;
    this.velocities[attrIndex + 1] = input.vy;
    this.velocities[attrIndex + 2] = 0;
    this.directions[index * 2] = input.dirX;
    this.directions[index * 2 + 1] = input.dirY;
    this.lengths[index] = input.length;
    this.widths[index] = input.width;
    this.lives[index] = 1;
    this.lifeRates[index] = 1 / input.life;
    this.dampings[index] = input.damping;
    this.seeds[index] = this.random();
    this.tints[index] = input.tint;
  }
}
