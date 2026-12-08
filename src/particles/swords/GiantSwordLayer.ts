import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { clamp, smoothstep } from '../../utils/math';
import { buildGiantSwordPoints } from './giantSwordGeometry';
import giantFragment from './shaders/giantSword.frag.glsl?raw';
import giantVertex from './shaders/giantSword.vert.glsl?raw';
import ringFragment from './shaders/giantSwordRing.frag.glsl?raw';
import ringVertex from './shaders/giantSwordRing.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

const GIANT_DURATION = 2.75;

/**
 * 巨剑斩：双手前推触发的重事件。
 * 粒子从空中汇聚成一把真正有护手、剑柄、剑穗的巨剑，
 * 随后向镜头方向斜斩，最后崩解成剑屑并推开一圈冲击波。
 */
export class GiantSwordLayer implements ParticleLayer {
  readonly object = new Group();
  private readonly swordGeometry: BufferGeometry;
  private readonly swordMaterial: ShaderMaterial;
  private readonly swordPoints: Points;
  private readonly ringGeometry: BufferGeometry;
  private readonly ringMaterial: ShaderMaterial;
  private readonly ringPoints: Points;

  private active = false;
  private elapsed = 0;
  private impacted = false;

  /**
   * 静止时留在远景的“剑碑”：让首屏和剑阵有一个明确的视觉锚点，
   * 前推时真正的巨剑再从这里长出来。用很低的透明度避免抢戏。
   */
  private idleReveal = 0;
  private idleOpacity = 0;
  private idleScale = 0.52;
  private idleRotation = -0.5;
  private readonly idlePosition = new Vector3(0.72, -1.25, -2.3);
  private idleAlpha = 0;
  private idleCooldown = 0;

  constructor(
    pixelRatio: number,
    density = 1,
    private readonly requestShake?: (amount: number) => void,
  ) {
    const random = createRandom(0x6b1c4f);
    const points = buildGiantSwordPoints(density);
    const positions = new Float32Array(points.length * 3);
    const parts = new Float32Array(points.length);
    const sizes = new Float32Array(points.length);
    const stretches = new Float32Array(points.length);
    const seeds = new Float32Array(points.length);
    const details = new Float32Array(points.length);

    points.forEach((point, index) => {
      positions[index * 3] = point.x;
      positions[index * 3 + 1] = point.y;
      positions[index * 3 + 2] = point.z;
      parts[index] = point.part;
      sizes[index] = point.size;
      stretches[index] = point.stretch;
      seeds[index] = point.seed;
      details[index] = point.detail;
    });

    this.swordGeometry = new BufferGeometry();
    this.swordGeometry.setAttribute(
      'position',
      new Float32BufferAttribute(positions, 3),
    );
    this.swordGeometry.setAttribute('aPart', new Float32BufferAttribute(parts, 1));
    this.swordGeometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    this.swordGeometry.setAttribute(
      'aStretch',
      new Float32BufferAttribute(stretches, 1),
    );
    this.swordGeometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    this.swordGeometry.setAttribute(
      'aDetail',
      new Float32BufferAttribute(details, 1),
    );

    this.swordMaterial = new ShaderMaterial({
      ...composeParticleShaders(giantVertex, giantFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uReveal: { value: 0 },
        uDissolve: { value: 0 },
        uSlash: { value: 0 },
        uOpacity: { value: 0 },
        uCold: { value: new Color('#5f939b') },
        uSilver: { value: new Color('#e8f4f5') },
        uGold: { value: new Color('#f3c46d') },
        uBronze: { value: new Color('#a9763c') },
        uCrimson: { value: new Color('#9a3140') },
        uGrip: { value: new Color('#101c20') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.swordPoints = new Points(this.swordGeometry, this.swordMaterial);
    this.swordPoints.frustumCulled = false;
    this.swordPoints.renderOrder = 31;
    this.swordPoints.visible = false;
    this.object.add(this.swordPoints);

    const ringCount = Math.max(160, Math.round(900 * density));
    const ringPositions = new Float32Array(ringCount * 3);
    const ringSizes = new Float32Array(ringCount);
    const ringSeeds = new Float32Array(ringCount);
    const ringTints = new Float32Array(ringCount);

    for (let i = 0; i < ringCount; i += 1) {
      const angle = randomRange(random, 0, Math.PI * 2);
      const radius = randomRange(random, 0.96, 1.05);
      ringPositions[i * 3] = Math.cos(angle) * radius;
      ringPositions[i * 3 + 1] = Math.sin(angle) * radius;
      ringPositions[i * 3 + 2] = randomRange(random, -0.03, 0.03);
      ringSizes[i] = randomRange(random, 1.2, 3.4);
      ringSeeds[i] = random();
      ringTints[i] = random();
    }

    this.ringGeometry = new BufferGeometry();
    this.ringGeometry.setAttribute(
      'position',
      new Float32BufferAttribute(ringPositions, 3),
    );
    this.ringGeometry.setAttribute(
      'aSize',
      new Float32BufferAttribute(ringSizes, 1),
    );
    this.ringGeometry.setAttribute(
      'aSeed',
      new Float32BufferAttribute(ringSeeds, 1),
    );
    this.ringGeometry.setAttribute(
      'aTint',
      new Float32BufferAttribute(ringTints, 1),
    );

    this.ringMaterial = new ShaderMaterial({
      ...composeParticleShaders(ringVertex, ringFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uPixelRatio: { value: pixelRatio },
        uRadius: { value: 1 },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uGold: { value: new Color('#f3c46d') },
        uSilver: { value: new Color('#e8f4f5') },
        uCold: { value: new Color('#5f939b') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.ringPoints = new Points(this.ringGeometry, this.ringMaterial);
    this.ringPoints.frustumCulled = false;
    this.ringPoints.renderOrder = 32;
    this.ringPoints.visible = false;
    this.ringPoints.position.set(0, -1.2, 0.8);
    this.object.add(this.ringPoints);
    this.object.visible = false;
  }

  setIdleMonument(
    reveal: number,
    opacity: number,
    position?: Vector3,
    scale = 0.52,
    rotation = -0.5,
  ): void {
    this.idleReveal = clamp(reveal, 0, 1);
    this.idleOpacity = clamp(opacity, 0, 1);
    this.idleScale = scale;
    this.idleRotation = rotation;

    if (position) {
      this.idlePosition.copy(position);
    }
  }

  trigger(): void {
    // 斩击中的短暂连推不重复触发，避免剑影叠在一起。
    if (this.active && this.elapsed < GIANT_DURATION * 0.55) {
      return;
    }

    this.active = true;
    this.elapsed = 0;
    this.impacted = false;
    this.idleAlpha = 0;
    this.idleCooldown = 1.8;
    this.object.visible = true;
    this.swordPoints.visible = true;
  }

  update(context: FieldContext): void {
    this.swordMaterial.uniforms.uTime.value = context.time;
    this.ringMaterial.uniforms.uTime.value = context.time;

    if (!this.active) {
      this.ringMaterial.uniforms.uOpacity.value = 0;
      this.ringPoints.visible = false;

      if (this.idleReveal <= 0) {
        this.swordMaterial.uniforms.uOpacity.value = 0;
        this.swordPoints.visible = false;
        this.object.visible = false;
        return;
      }

      this.idleCooldown = Math.max(0, this.idleCooldown - context.delta);
      const targetAlpha =
        this.idleCooldown <= 0 ? this.idleOpacity : 0;
      this.idleAlpha +=
        (targetAlpha - this.idleAlpha) *
        (1 - Math.exp(-context.delta / 0.7));

      if (this.idleAlpha < 0.002) {
        this.swordMaterial.uniforms.uOpacity.value = 0;
        this.swordPoints.visible = false;
        this.object.visible = false;
        return;
      }

      this.swordMaterial.uniforms.uReveal.value = this.idleReveal;
      this.swordMaterial.uniforms.uDissolve.value = 0;
      this.swordMaterial.uniforms.uSlash.value = 0;
      this.swordMaterial.uniforms.uOpacity.value = this.idleAlpha;
      this.object.position.copy(this.idlePosition);
      this.object.rotation.set(0, 0, this.idleRotation);
      this.object.scale.setScalar(this.idleScale);
      this.object.visible = true;
      this.swordPoints.visible = true;
      return;
    }

    this.elapsed += context.delta;
    const progress = clamp(this.elapsed / GIANT_DURATION, 0, 1);
    const reveal = smoothstep(0.0, 0.22, progress);
    const appear = smoothstep(0.08, 0.28, progress);
    const slash = smoothstep(0.46, 0.66, progress);
    const dissolve = smoothstep(0.78, 1.0, progress);
    const fade = 1 - smoothstep(0.86, 1.0, progress);

    // 巨剑整把都在画幅内：剑首在下方，剑尖向上，随后向镜头方向斜斩。
    const y = -2.1 + appear * 0.18 - slash * 0.28;
    const z = 0.15 + slash * 1.15;
    this.object.position.set(
      context.focus.x,
      context.focus.y + y,
      context.focus.z + z,
    );
    this.object.rotation.z =
      -0.66 + appear * 0.12 + slash * 0.52;
    this.object.rotation.x =
      -0.06 + appear * 0.04 + slash * 0.4;
    this.object.scale.setScalar(0.58 + appear * 0.04 + slash * 0.04);

    const uniforms = this.swordMaterial.uniforms;
    uniforms.uReveal.value = reveal;
    uniforms.uDissolve.value = dissolve;
    uniforms.uSlash.value = slash;
    uniforms.uOpacity.value = fade;

    const ringProgress = clamp((progress - 0.55) / 0.4, 0, 1);
    const ringOpacity =
      ringProgress <= 0
        ? 0
        : Math.sin(ringProgress * Math.PI) * (1 - ringProgress * 0.25);

    this.ringMaterial.uniforms.uRadius.value = 0.8 + ringProgress * 5.6;
    this.ringMaterial.uniforms.uOpacity.value = ringOpacity * 0.9;
    this.ringPoints.visible = ringOpacity > 0.01;

    if (!this.impacted && progress >= 0.6) {
      this.impacted = true;
      this.requestShake?.(1.15);
    }

    if (progress >= 1) {
      this.active = false;
      this.swordPoints.visible = false;
      this.ringPoints.visible = false;
      this.object.visible = false;
    }
  }

  resize(_aspect: number, pixelRatio: number): void {
    this.swordMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.ringMaterial.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    this.swordGeometry.dispose();
    this.swordMaterial.dispose();
    this.ringGeometry.dispose();
    this.ringMaterial.dispose();
    this.object.removeFromParent();
  }
}
