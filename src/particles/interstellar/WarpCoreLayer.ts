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
import warpCoreFragment from './shaders/warpCore.frag.glsl?raw';
import warpCoreVertex from './shaders/warpCore.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

export class WarpCoreLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number, density = 1) {
    const random = createRandom(0x8d4b12);
    const count = scaledCount(320, density, 40);
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const radii = new Float32Array(count);
    const depths = new Float32Array(count);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const whiteMixes = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const angle = randomRange(random, 0, Math.PI * 2);
      const radius = Math.sqrt(random()) * randomRange(random, 0.02, 0.44);
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius;
      positions[i * 3 + 2] = randomRange(random, -0.1, 0.1);
      phases[i] = angle;
      speeds[i] = randomRange(random, 0.4, 1.8);
      radii[i] = radius;
      depths[i] = randomRange(random, -0.14, 0.14);
      sizes[i] = randomRange(random, 0.9, 4.2);
      seeds[i] = randomRange(random, 0, 1);
      whiteMixes[i] = randomRange(random, 0, 0.75);
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
    this.geometry.setAttribute('aSpeed', new Float32BufferAttribute(speeds, 1));
    this.geometry.setAttribute('aOrbitRadius', new Float32BufferAttribute(radii, 1));
    this.geometry.setAttribute('aDepth', new Float32BufferAttribute(depths, 1));
    this.geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    this.geometry.setAttribute('aWhiteMix', new Float32BufferAttribute(whiteMixes, 1));

    this.material = new ShaderMaterial({
      ...composeParticleShaders(warpCoreVertex, warpCoreFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uCenter: { value: new Vector3() },
        uTime: { value: 0 },
        uIntensity: { value: 0.2 },
        uOpacity: { value: 1 },
        uPixelRatio: { value: pixelRatio },
        uCyan: { value: new Color('#4adbe2') },
        uWhite: { value: new Color('#e8fbfc') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    // 少量更大的核心粒子，负责 Bloom 的中心过曝。
    for (let i = 0; i < Math.min(10, count); i += 1) {
      positions[i * 3] = randomRange(random, -0.03, 0.03);
      positions[i * 3 + 1] = randomRange(random, -0.03, 0.03);
      positions[i * 3 + 2] = randomRange(random, -0.03, 0.03);
      radii[i] = 0.01;
      sizes[i] = randomRange(random, 7, 13);
      whiteMixes[i] = randomRange(random, 0.5, 1);
    }

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 8;
  }

  setState(center: Vector3, intensity: number, opacity = 1): void {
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
