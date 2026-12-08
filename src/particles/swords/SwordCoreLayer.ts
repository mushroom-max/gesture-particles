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
import coreFragment from './shaders/swordCore.frag.glsl?raw';
import coreVertex from './shaders/swordCore.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

/**
 * 剑阵中心的高能核心。平时只是一粒冷光，握拳收拢时变成带十字星芒的炽白核心。
 * 它单独放在 Bloom 层，保证只有核心过曝，剑身保持锋利的金属层次。
 */
export class SwordCoreLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number, density = 1) {
    const random = createRandom(0x2d9c41);
    const count = scaledCount(260, density, 48);
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const radii = new Float32Array(count);
    const depths = new Float32Array(count);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const goldMixes = new Float32Array(count);
    const sparks = new Float32Array(count);
    const stretches = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const angle = randomRange(random, 0, Math.PI * 2);
      const radius = Math.sqrt(random()) * randomRange(random, 0.02, 0.34);
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius;
      positions[i * 3 + 2] = randomRange(random, -0.14, 0.14);
      phases[i] = angle;
      speeds[i] = randomRange(random, 0.25, 1.4);
      radii[i] = radius;
      depths[i] = randomRange(random, -0.16, 0.16);
      sizes[i] = randomRange(random, 0.8, 2.8);
      seeds[i] = randomRange(random, 0, 1);
      goldMixes[i] = randomRange(random, 0.04, 0.38);
      sparks[i] = random() < 0.06 ? 1 : random() * 0.25;
      stretches[i] = randomRange(random, 1, 2.4);
    }

    // 几颗更大的星芒，负责核心的过曝和方向感。
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2 + randomRange(random, -0.2, 0.2);
      const radius = randomRange(random, 0.005, 0.03);
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius;
      positions[i * 3 + 2] = randomRange(random, -0.02, 0.02);
      sizes[i] = randomRange(random, 5.5, 9.5);
      sparks[i] = 1;
      stretches[i] = randomRange(random, 1.6, 3.2);
      goldMixes[i] = randomRange(random, 0.08, 0.3);
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
    this.geometry.setAttribute('aSpeed', new Float32BufferAttribute(speeds, 1));
    this.geometry.setAttribute('aOrbitRadius', new Float32BufferAttribute(radii, 1));
    this.geometry.setAttribute('aDepth', new Float32BufferAttribute(depths, 1));
    this.geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    this.geometry.setAttribute('aGoldMix', new Float32BufferAttribute(goldMixes, 1));
    this.geometry.setAttribute('aSpark', new Float32BufferAttribute(sparks, 1));
    this.geometry.setAttribute('aStretch', new Float32BufferAttribute(stretches, 1));

    this.material = new ShaderMaterial({
      ...composeParticleShaders(coreVertex, coreFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uCenter: { value: new Vector3() },
        uTime: { value: 0 },
        uIntensity: { value: 0.2 },
        uOpacity: { value: 1 },
        uPixelRatio: { value: pixelRatio },
        uCold: { value: new Color('#a8d8de') },
        uGold: { value: new Color('#ffd27a') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 11;
  }

  setState(center: Vector3, intensity: number, opacity: number): void {
    this.material.uniforms.uCenter.value.copy(center);
    this.material.uniforms.uIntensity.value = intensity;
    this.material.uniforms.uOpacity.value = opacity;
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
