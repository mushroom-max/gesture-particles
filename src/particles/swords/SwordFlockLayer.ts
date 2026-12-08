import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
} from 'three';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import { buildSwordTemplateSet } from './swordGeometry';
import flockFragment from './shaders/swordFlock.frag.glsl?raw';
import flockVertex from './shaders/swordFlock.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

const NEAR_SWORDS = 7;
const MID_SWORDS = 11;
const FAR_SWORDS = 15;

/**
 * 全屏游弋的飞剑。
 * 近景剑保留护手/剑柄/剑穗，远景剑只留下细长的刃光；
 * 它们不属于剑阵，负责把画面从“中心一团”扩展成整个空间都有剑气的场面。
 */
export class SwordFlockLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number, density = 1) {
    const random = createRandom(0x2f8b7d);
    const templates = buildSwordTemplateSet(3, density);
    const nearCount = scaledCount(NEAR_SWORDS, density, 4);
    const midCount = scaledCount(MID_SWORDS, density, 7);
    const farCount = scaledCount(FAR_SWORDS, density, 9);
    const swordCount = nearCount + midCount + farCount;
    const swords: Array<{
      startX: number;
      startY: number;
      startZ: number;
      dirX: number;
      dirY: number;
      span: number;
      speed: number;
      phase: number;
      scale: number;
      tier: number;
      tilt: number;
      spin: number;
    }> = [];

    for (let i = 0; i < swordCount; i += 1) {
      const tier = i < nearCount ? 0 : i < nearCount + midCount ? 1 : 2;
      const angle = randomRange(random, 0, Math.PI * 2);
      const z =
        tier === 0
          ? randomRange(random, 0.5, 1.8)
          : tier === 1
            ? randomRange(random, -1.1, 0.4)
            : randomRange(random, -3.2, -1.0);

      swords.push({
        startX: randomRange(random, -5.6, 5.6),
        startY: randomRange(random, -3.2, 3.2),
        startZ: z,
        dirX: Math.cos(angle),
        dirY: Math.sin(angle) * 0.8,
        span: randomRange(random, 9, 15),
        speed: randomRange(random, 0.018, 0.045),
        phase: random(),
        scale:
          tier === 0
            ? randomRange(random, 2.2, 3.2)
            : tier === 1
              ? randomRange(random, 1.4, 2.0)
              : randomRange(random, 0.8, 1.2),
        tier,
        tilt: randomRange(random, -0.5, 0.5),
        spin: randomRange(random, -0.6, 0.6),
      });
    }

    let total = 0;

    for (let i = 0; i < swordCount; i += 1) {
      total += templates[i % 3].length;
    }

    const positions = new Float32Array(total * 3);
    const starts = new Float32Array(total * 3);
    const dirs = new Float32Array(total * 2);
    const motion = new Float32Array(total * 4);
    const orientation = new Float32Array(total * 4);
    const misc = new Float32Array(total * 4);

    let index = 0;

    for (let s = 0; s < swordCount; s += 1) {
      const sword = swords[s];
      const template = templates[s % 3];

      for (const point of template) {
        positions[index * 3] = point.x;
        positions[index * 3 + 1] = point.y;
        positions[index * 3 + 2] = point.z;
        starts[index * 3] = sword.startX;
        starts[index * 3 + 1] = sword.startY;
        starts[index * 3 + 2] = sword.startZ;
        dirs[index * 2] = sword.dirX;
        dirs[index * 2 + 1] = sword.dirY;
        motion[index * 4] = sword.span;
        motion[index * 4 + 1] = sword.speed;
        motion[index * 4 + 2] = sword.phase;
        motion[index * 4 + 3] = sword.scale;
        orientation[index * 4] = sword.tilt;
        orientation[index * 4 + 1] = sword.spin;
        orientation[index * 4 + 2] = point.detail;
        orientation[index * 4 + 3] = sword.tier;
        misc[index * 4] = point.part;
        misc[index * 4 + 1] = point.size;
        misc[index * 4 + 2] = point.stretch;
        misc[index * 4 + 3] = point.seed;
        index += 1;
      }
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aStart', new Float32BufferAttribute(starts, 3));
    this.geometry.setAttribute('aDir', new Float32BufferAttribute(dirs, 2));
    this.geometry.setAttribute('aMotion', new Float32BufferAttribute(motion, 4));
    this.geometry.setAttribute(
      'aOrientation',
      new Float32BufferAttribute(orientation, 4),
    );
    this.geometry.setAttribute('aMisc', new Float32BufferAttribute(misc, 4));

    this.material = new ShaderMaterial({
      ...composeParticleShaders(flockVertex, flockFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uOpacity: { value: 0.42 },
        uBoost: { value: 0 },
        uDetail: { value: 0.5 },
        uCold: { value: new Color('#4f8792') },
        uSilver: { value: new Color('#e2f0f2') },
        uGold: { value: new Color('#f0bf6a') },
        uCrimson: { value: new Color('#8f2f3b') },
        uGrip: { value: new Color('#16282c') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 8;
  }

  setState(opacity: number, boost: number, detail: number): void {
    this.material.uniforms.uOpacity.value = opacity;
    this.material.uniforms.uBoost.value = boost;
    this.material.uniforms.uDetail.value = detail;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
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
