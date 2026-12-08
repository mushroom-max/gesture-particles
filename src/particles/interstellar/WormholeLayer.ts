import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import {
  createRandom,
  randomGaussian,
  randomRange,
} from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import wormholeFragment from './shaders/wormhole.frag.glsl?raw';
import wormholeVertex from './shaders/wormhole.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

export class WormholeLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number, density = 1) {
    const random = createRandom(0x6a3f87);
    const count = scaledCount(5600, density, 620);
    const positions = new Float32Array(count * 3);
    const angles = new Float32Array(count);
    const radii = new Float32Array(count);
    const heights = new Float32Array(count);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const tier = random();
      let radius: number;

      if (tier < 0.24) {
        radius = randomRange(random, 0.2, 0.62);
      } else if (tier < 0.7) {
        radius = randomRange(random, 0.62, 1.2);
      } else {
        radius = randomRange(random, 1.2, 1.85);
      }

      // 三条旋臂：角度围绕 0/120/240°，再加一点高斯扩散。
      const arm = Math.floor(random() * 3);
      angles[i] =
        (arm / 3) * Math.PI * 2 +
        randomGaussian(random) * 0.38 +
        randomRange(random, -0.18, 0.18);
      radii[i] = radius;
      heights[i] =
        randomGaussian(random) * (0.035 + radius * 0.055);
      sizes[i] = randomRange(random, 1.0, 3.8);
      phases[i] = randomRange(random, 0, Math.PI * 2);
      speeds[i] = 0.18 + (1 - radius / 1.9) * 1.9;
      seeds[i] = randomRange(random, 0, 1);
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aAngle', new Float32BufferAttribute(angles, 1));
    this.geometry.setAttribute('aRadius', new Float32BufferAttribute(radii, 1));
    this.geometry.setAttribute('aHeight', new Float32BufferAttribute(heights, 1));
    this.geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
    this.geometry.setAttribute('aSpeed', new Float32BufferAttribute(speeds, 1));
    this.geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));

    this.material = new ShaderMaterial({
      ...composeParticleShaders(wormholeVertex, wormholeFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uCenter: { value: new Vector3() },
        uTime: { value: 0 },
        uGather: { value: 0 },
        uTunnel: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uCyan: { value: new Color('#5ff1f2') },
        uPurple: { value: new Color('#9d7ae0') },
        uBlue: { value: new Color('#3f69b5') },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 6;
  }

  setState(
    center: Vector3,
    gather: number,
    tunnel: number,
    opacity = 1,
  ): void {
    this.material.uniforms.uCenter.value.copy(center);
    this.material.uniforms.uGather.value = gather;
    this.material.uniforms.uTunnel.value = tunnel;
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
