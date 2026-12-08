import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import { buildSwordTemplateSet } from './swordGeometry';
import formationFragment from './shaders/swordFormation.frag.glsl?raw';
import formationVertex from './shaders/swordFormation.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

export interface SwordFormationState {
  center: Vector3;
  radiusScale: number;
  spinAngle: number;
  scatter: number;
  opacity: number;
  /** 来自手势状态机的连续收拢强度，0..1。 */
  gather: number;
  /** 双手拉开时的扩张。 */
  spread: number;
  /** 双手前推时的靠近/放大。 */
  push: number;
  /** 细节阈值：越高，剑柄/剑穗/铭文越完整。 */
  detail: number;
  /** 当前剑阵形态与上一形态，两者按 morph 混合。 */
  modeA: number;
  modeB: number;
  morph: number;
}

const BASE_SWORDS = 44;
const TEMPLATE_SETS = 4;

/**
 * 万剑归宗的主体：每把剑都是有厚度、护手、剑柄、剑穗和铭文的粒子古剑。
 * 剑阵形变完全在顶点着色器里完成，形态切换通过 modeA/modeB + morph 连续过渡。
 */
export class SwordFormationLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number, density = 1) {
    const random = createRandom(0x71c2a9);
    const swordCount = scaledCount(BASE_SWORDS, density, 22);
    const templates = buildSwordTemplateSet(TEMPLATE_SETS, density);
    const swords: Array<{
      orbit: number;
      radius: number;
      height: number;
      depth: number;
      scale: number;
      phase: number;
      dirBias: number;
      tilt: number;
      runeSeed: number;
      tasselPhase: number;
      scatterAngle: number;
      scatterDist: number;
      tier: number;
    }> = [];

    for (let i = 0; i < swordCount; i += 1) {
      const orbit =
        (i / swordCount) * Math.PI * 2 + randomRange(random, -0.14, 0.14);
      const radius =
        0.82 + (i % 6) * 0.34 + randomRange(random, -0.06, 0.06);
      const depth =
        ((i % 5) - 2) * 0.27 + Math.sin(orbit * 2.0) * 0.17;
      const tier = depth < -0.24 ? 2 : depth > 0.14 ? 0 : 1;
      const scale =
        tier === 0
          ? randomRange(random, 2.8, 4.1)
          : tier === 1
            ? randomRange(random, 1.7, 2.4)
            : randomRange(random, 1.1, 1.6);

      swords.push({
        orbit,
        radius,
        height: ((i * 7) % 13) / 12 * 2 - 1,
        depth,
        scale,
        phase: randomRange(random, 0, Math.PI * 2),
        dirBias: randomRange(random, -0.35, 0.35),
        tilt: randomRange(random, -0.32, 0.32),
        runeSeed: random(),
        tasselPhase: randomRange(random, 0, Math.PI * 2),
        scatterAngle: orbit + randomRange(random, -0.55, 0.55),
        scatterDist: randomRange(random, 0.35, 1.25),
        tier,
      });
    }

    let total = 0;

    for (let i = 0; i < swordCount; i += 1) {
      total += templates[i % TEMPLATE_SETS].length;
    }

    const positions = new Float32Array(total * 3);
    const orbitData = new Float32Array(total * 4);
    const swordData = new Float32Array(total * 4);
    const fxData = new Float32Array(total * 4);
    const misc = new Float32Array(total * 4);
    const meta = new Float32Array(total * 2);

    let index = 0;

    for (let s = 0; s < swordCount; s += 1) {
      const sword = swords[s];
      const template = templates[s % TEMPLATE_SETS];

      for (const point of template) {
        positions[index * 3] = point.x;
        positions[index * 3 + 1] = point.y;
        positions[index * 3 + 2] = point.z;
        orbitData[index * 4] = sword.orbit;
        orbitData[index * 4 + 1] = sword.radius;
        orbitData[index * 4 + 2] = sword.height;
        orbitData[index * 4 + 3] = sword.depth;
        swordData[index * 4] = sword.scale;
        swordData[index * 4 + 1] = sword.phase;
        swordData[index * 4 + 2] = sword.dirBias;
        swordData[index * 4 + 3] = sword.tilt;
        fxData[index * 4] = sword.runeSeed;
        fxData[index * 4 + 1] = sword.tasselPhase;
        fxData[index * 4 + 2] = sword.scatterAngle;
        fxData[index * 4 + 3] = sword.scatterDist;
        misc[index * 4] = point.part;
        misc[index * 4 + 1] = point.size;
        misc[index * 4 + 2] = point.stretch;
        misc[index * 4 + 3] = point.seed;
        meta[index * 2] = point.detail;
        meta[index * 2 + 1] = sword.tier;
        index += 1;
      }
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aOrbitData', new Float32BufferAttribute(orbitData, 4));
    this.geometry.setAttribute('aSwordData', new Float32BufferAttribute(swordData, 4));
    this.geometry.setAttribute('aFxData', new Float32BufferAttribute(fxData, 4));
    this.geometry.setAttribute('aMisc', new Float32BufferAttribute(misc, 4));
    this.geometry.setAttribute('aMeta', new Float32BufferAttribute(meta, 2));

    this.material = new ShaderMaterial({
      ...composeParticleShaders(formationVertex, formationFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uCenter: { value: new Vector3() },
        uRadiusScale: { value: 1 },
        uSpinAngle: { value: 0 },
        uScatter: { value: 0 },
        uOpacity: { value: 1 },
        uGather: { value: 0 },
        uSpread: { value: 1 },
        uPush: { value: 0 },
        uDetail: { value: 0.42 },
        uModeA: { value: 0 },
        uModeB: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uTime: { value: 0 },
        uCold: { value: new Color('#356a74') },
        uSilver: { value: new Color('#d7eaed') },
        uGold: { value: new Color('#f0ba63') },
        uBronze: { value: new Color('#9b6b34') },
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
    this.object.renderOrder = 10;
  }

  setState(state: SwordFormationState): void {
    const uniforms = this.material.uniforms;
    uniforms.uCenter.value.copy(state.center);
    uniforms.uRadiusScale.value = state.radiusScale;
    uniforms.uSpinAngle.value = state.spinAngle;
    uniforms.uScatter.value = state.scatter;
    uniforms.uOpacity.value = state.opacity;
    uniforms.uGather.value = state.gather;
    uniforms.uSpread.value = state.spread;
    uniforms.uPush.value = state.push;
    uniforms.uDetail.value = state.detail;
    uniforms.uModeA.value = state.modeA;
    uniforms.uModeB.value = state.modeB;
    uniforms.uMorph.value = state.morph;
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
