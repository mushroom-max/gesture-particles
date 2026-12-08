import {
  AdditiveBlending,
  Color,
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
import driftFragment from './shaders/petalDrift.frag.glsl?raw';
import driftVertex from './shaders/petalDrift.vert.glsl?raw';

const BASE_COUNT = 190;

/**
 * 空中飘落的花瓣。每片花瓣是带物种轮廓的实例化四边形：
 * 桃花圆润、樱花带缺口、百合细长、彼岸花窄而卷、牡丹边缘起皱。
 */
export class PetalDriftLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private burst = 0;

  constructor(_pixelRatio: number, density = 1) {
    const random = createRandom(0x7b4c25);
    const count = scaledCount(BASE_COUNT, density, 46);
    const geometry = createInstancedQuad(count);
    const offsets = new Float32Array(count * 3);
    const sizesX = new Float32Array(count);
    const sizesY = new Float32Array(count);
    const phases = new Float32Array(count);
    const spins = new Float32Array(count);
    const rises = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const species = new Float32Array(count);
    const opacities = new Float32Array(count);

    const palettes = [
      ['#e05c7e', '#ffc7d4', '#fff0f4'],
      ['#e98ca7', '#ffd3df', '#fff7f9'],
      ['#eee5d3', '#fff9eb', '#f0d493'],
      ['#b52b42', '#e45861', '#ffb08a'],
      ['#b03153', '#e7738a', '#ffe0d8'],
    ] as const;

    for (let i = 0; i < count; i += 1) {
      const angle = randomRange(random, 0, Math.PI * 2);
      const radius = Math.sqrt(random()) * 2.2;
      const z = randomRange(random, -0.6, 1.0);
      const speciesIndex = Math.floor(random() * 5);
      const palette = palettes[speciesIndex];
      const color = new Color(palette[0]).lerp(
        new Color(palette[1]),
        random(),
      );
      color.lerp(new Color(palette[2]), random() * 0.22);

      offsets[i * 3] = Math.cos(angle) * radius;
      offsets[i * 3 + 1] = Math.sin(angle) * radius * 0.8;
      offsets[i * 3 + 2] = z;
      sizesX[i] = randomRange(random, 0.05, 0.11) * (1 + z * 0.12);
      sizesY[i] = randomRange(random, 0.08, 0.18) * (1 + z * 0.12);
      phases[i] = randomRange(random, 0, 1);
      spins[i] = randomRange(random, -0.5, 0.5);
      rises[i] = randomRange(random, 0.03, 0.075);
      seeds[i] = random();
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      species[i] = speciesIndex;
      opacities[i] = randomRange(random, 0.16, 0.34);
    }

    geometry.setAttribute('aOffset', new InstancedBufferAttribute(offsets, 3));
    geometry.setAttribute('aSizeX', new InstancedBufferAttribute(sizesX, 1));
    geometry.setAttribute('aSizeY', new InstancedBufferAttribute(sizesY, 1));
    geometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    geometry.setAttribute('aSpin', new InstancedBufferAttribute(spins, 1));
    geometry.setAttribute('aRise', new InstancedBufferAttribute(rises, 1));
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
    geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aSpecies', new InstancedBufferAttribute(species, 1));
    geometry.setAttribute('aOpacity', new InstancedBufferAttribute(opacities, 1));

    this.geometry = geometry;
    this.material = new ShaderMaterial({
      vertexShader: driftVertex,
      fragmentShader: `${noise}\n${driftFragment}`,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.9 },
        uBurst: { value: 0 },
        uWind: { value: new Vector3() },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 14;
  }

  setBurst(value: number): void {
    this.burst = value;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
    this.material.uniforms.uWind.value.copy(context.focusVelocity);
    this.burst *= Math.exp(-context.delta / 0.9);
    this.material.uniforms.uBurst.value = this.burst;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }
}
