import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
} from 'three';
import { createInstancedQuad } from './quadGeometry';
import { createRandom, randomRange } from './seededRandom';
import type { FieldContext, ParticleLayer } from './types';
import { scaledCount } from '../utils/math';
import bokehFragment from './shaders/bokeh.frag.glsl?raw';
import bokehVertex from './shaders/bokeh.vert.glsl?raw';

export interface BokehPalette {
  colorA: string;
  colorB: string;
  accent: string;
}

/**
 * 大颗、极淡的前景散景。用来制造景深和空气感，
 * 不是“满屏亮点”：数量少、尺寸大、透明度低、移动慢。
 */
export class BokehLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(
    view: {
      aspect: number;
      tanHalfFov: number;
      cameraZ: number;
      density?: number;
      backgroundDensity?: number;
    },
    pixelRatio: number,
    palette: BokehPalette,
    seed = 0x3a71c9,
  ) {
    const random = createRandom(seed);
    const density = view.backgroundDensity ?? view.density ?? 1;
    const count = scaledCount(44, density, 16);
    const geometry = createInstancedQuad(count);
    const offsets = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const opacities = new Float32Array(count);
    const seeds = new Float32Array(count);

    const colorA = new Color(palette.colorA);
    const colorB = new Color(palette.colorB);
    const accent = new Color(palette.accent);

    for (let i = 0; i < count; i += 1) {
      const z = randomRange(random, -0.2, 2.8);
      const halfHeight = view.tanHalfFov * (view.cameraZ - z);
      const x = randomRange(
        random,
        -halfHeight * view.aspect * 1.2,
        halfHeight * view.aspect * 1.2,
      );
      const y = randomRange(random, -halfHeight * 1.2, halfHeight * 1.2);

      offsets[i * 3] = x;
      offsets[i * 3 + 1] = y;
      offsets[i * 3 + 2] = z;
      sizes[i] = randomRange(random, 0.05, 0.25) * (0.7 + (z + 0.2) * 0.25);
      phases[i] = randomRange(random, 0, Math.PI * 2);
      speeds[i] = randomRange(random, 0.008, 0.03);
      opacities[i] = randomRange(random, 0.016, 0.052);

      const color = colorA.clone().lerp(colorB, random() ** 1.4);
      color.lerp(accent, random() * 0.3);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      seeds[i] = random();
    }

    geometry.setAttribute('aOffset', new InstancedBufferAttribute(offsets, 3));
    geometry.setAttribute('aSize', new InstancedBufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new InstancedBufferAttribute(speeds, 1));
    geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aOpacity', new InstancedBufferAttribute(opacities, 1));
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));

    this.geometry = geometry;
    this.material = new ShaderMaterial({
      vertexShader: bokehVertex,
      fragmentShader: bokehFragment,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uParallax: { value: new Vector2() },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
    this.material.uniforms.uParallax.value.copy(context.parallax);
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
