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
import { createInstancedQuad } from './quadGeometry';
import { createRandom, randomRange, type Random } from './seededRandom';
import trailFragment from './shaders/trail.frag.glsl?raw';
import trailVertex from './shaders/trail.vert.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from './types';

const POOL_SIZE = 720;
const MIN_SPEED = 0.16;
const MAX_SPEED = 4.8;

export class TrailLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly random: Random = createRandom(0x8ac31d);

  private readonly positions = new Float32Array(POOL_SIZE * 3);
  private readonly velocities = new Float32Array(POOL_SIZE * 3);
  private readonly directions = new Float32Array(POOL_SIZE * 2);
  private readonly lengths = new Float32Array(POOL_SIZE);
  private readonly widths = new Float32Array(POOL_SIZE);
  private readonly lives = new Float32Array(POOL_SIZE);
  private readonly lifeRates = new Float32Array(POOL_SIZE);
  private readonly seeds = new Float32Array(POOL_SIZE);

  private readonly positionAttribute: InstancedBufferAttribute;
  private readonly directionAttribute: InstancedBufferAttribute;
  private readonly lengthAttribute: InstancedBufferAttribute;
  private readonly widthAttribute: InstancedBufferAttribute;
  private readonly lifeAttribute: InstancedBufferAttribute;
  private readonly seedAttribute: InstancedBufferAttribute;

  private cursor = 0;
  private accumulator = 0;

  constructor(hot: string = '#ffcf92', cool: string = '#6f86c8', opacity = 0.47) {
    this.geometry = createInstancedQuad(POOL_SIZE);

    this.positionAttribute = new InstancedBufferAttribute(this.positions, 3);
    this.directionAttribute = new InstancedBufferAttribute(this.directions, 2);
    this.lengthAttribute = new InstancedBufferAttribute(this.lengths, 1);
    this.widthAttribute = new InstancedBufferAttribute(this.widths, 1);
    this.lifeAttribute = new InstancedBufferAttribute(this.lives, 1);
    this.seedAttribute = new InstancedBufferAttribute(this.seeds, 1);

    this.positionAttribute.setUsage(DynamicDrawUsage);
    this.lifeAttribute.setUsage(DynamicDrawUsage);

    this.geometry.setAttribute('aPosition', this.positionAttribute);
    this.geometry.setAttribute('aDir', this.directionAttribute);
    this.geometry.setAttribute('aLength', this.lengthAttribute);
    this.geometry.setAttribute('aWidth', this.widthAttribute);
    this.geometry.setAttribute('aLife', this.lifeAttribute);
    this.geometry.setAttribute('aSeed', this.seedAttribute);

    this.material = new ShaderMaterial({
      vertexShader: trailVertex,
      fragmentShader: `${noise}\n${trailFragment}`,
      uniforms: {
        uHot: { value: new Color(hot) },
        uCool: { value: new Color(cool) },
        uOpacity: { value: opacity },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 30;
  }

  /** 换幕时只改颜色，不重建粒子池。 */
  setPalette(hot: Color, cool: Color, opacity: number): void {
    (this.material.uniforms.uHot.value as Color).copy(hot);
    (this.material.uniforms.uCool.value as Color).copy(cool);
    this.material.uniforms.uOpacity.value = opacity;
  }

  update(context: FieldContext): void {
    const speed = context.focusVelocity.length();
    const speedNorm = Math.min(
      1,
      Math.max(0, (speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED)),
    );

    if (context.focusActive && speed > MIN_SPEED) {
      const rate = 16 + Math.min(speed, 6) * 48;
      this.accumulator += rate * context.delta;
      const spawnCount = Math.min(14, Math.floor(this.accumulator));
      this.accumulator -= spawnCount;

      for (let i = 0; i < spawnCount; i += 1) {
        this.spawn(context.focus, context.focusVelocity, speedNorm);
      }
    } else {
      this.accumulator = 0;
    }

    const damping = Math.exp(-2.6 * context.delta);

    for (let i = 0; i < POOL_SIZE; i += 1) {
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

  private spawn(
    focus: Vector3,
    velocity: Vector3,
    speedNorm: number,
  ): void {
    const index = this.cursor % POOL_SIZE;
    const attrIndex = index * 3;
    this.cursor += 1;

    const jitterAngle = this.random() * Math.PI * 2;
    const jitterRadius = Math.sqrt(this.random()) * 0.026;

    this.positions[attrIndex] =
      focus.x + Math.cos(jitterAngle) * jitterRadius;
    this.positions[attrIndex + 1] =
      focus.y + Math.sin(jitterAngle) * jitterRadius;
    this.positions[attrIndex + 2] = focus.z;

    const vx = velocity.x * 0.16 +
      randomRange(this.random, -0.14, 0.14);
    const vy = velocity.y * 0.16 +
      randomRange(this.random, -0.14, 0.14);
    const vz = randomRange(this.random, -0.06, 0.06);

    this.velocities[attrIndex] = vx;
    this.velocities[attrIndex + 1] = vy;
    this.velocities[attrIndex + 2] = vz;

    // 拉长的方向跟手部运动方向一致，横向偏差很小。
    const dirAngle =
      Math.atan2(velocity.y, velocity.x) +
      randomRange(this.random, -0.2, 0.2);
    const dirX = Math.cos(dirAngle);
    const dirY = Math.sin(dirAngle);

    // 在运动方向两侧散开，让拖尾是粒子流而不是一条硬线。
    const lateral = randomRange(this.random, -0.07, 0.07);
    this.positions[attrIndex] += -dirY * lateral;
    this.positions[attrIndex + 1] += dirX * lateral;

    this.directions[index * 2] = dirX;
    this.directions[index * 2 + 1] = dirY;

    const variation = randomRange(this.random, 0.82, 1.18);
    this.lengths[index] =
      (0.045 + (0.2 - 0.045) * speedNorm) * variation;
    this.widths[index] =
      (0.022 + (0.012 - 0.022) * speedNorm) * variation;

    this.lives[index] = 1;
    this.lifeRates[index] = 1 / randomRange(this.random, 0.5, 1.05);
    this.seeds[index] = this.random();
  }
}
