import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { createInstancedQuad } from '../quadGeometry';
import {
  createRandom,
  randomRange,
} from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import deepSpaceFragment from './shaders/deepSpace.frag.glsl?raw';
import deepSpaceVertex from './shaders/deepSpace.vert.glsl?raw';

export class DeepSpaceLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly warpDir = new Vector2(0, 1);
  private readonly focus = new Vector3();

  constructor(
    view: {
      aspect: number;
      tanHalfFov: number;
      cameraZ: number;
      density?: number;
      backgroundDensity?: number;
      farDensity?: number;
    },
  ) {
    const random = createRandom(0x2e6bd1);
    const effectDensity = view.density ?? 1;
    const farCount = scaledCount(
      3200,
      view.farDensity ?? effectDensity,
      180,
    );
    const midCount = scaledCount(
      1800,
      view.backgroundDensity ?? effectDensity,
      120,
    );
    const nearCount = scaledCount(320, effectDensity, 26);
    const count = farCount + midCount + nearCount;
    const geometry = createInstancedQuad(count);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const drifts = new Float32Array(count);
    const opacities = new Float32Array(count);
    const seeds = new Float32Array(count);

    const farA = new Color('#1c3a6b');
    const farB = new Color('#2a4a86');
    const midA = new Color('#553f91');
    const midB = new Color('#7b5cba');
    const nearA = new Color('#4aa4b2');
    const nearB = new Color('#7ccbce');

    for (let i = 0; i < count; i += 1) {
      const tier = i < farCount ? 0 : i < farCount + midCount ? 1 : 2;
      let z: number;
      let colorA: Color;
      let colorB: Color;
      let sizeMin: number;
      let sizeMax: number;
      let opacity: number;
      let speedBase: number;
      let driftBase: number;

      if (tier === 0) {
        z = randomRange(random, -6, -3);
        colorA = farA;
        colorB = farB;
        sizeMin = 0.007;
        sizeMax = 0.022;
        opacity = randomRange(random, 0.12, 0.26);
        speedBase = 0.03;
        driftBase = 0.02;
      } else if (tier === 1) {
        z = randomRange(random, -3, -0.3);
        colorA = midA;
        colorB = midB;
        sizeMin = 0.011;
        sizeMax = 0.032;
        opacity = randomRange(random, 0.2, 0.4);
        speedBase = 0.06;
        driftBase = 0.04;
      } else {
        z = randomRange(random, -0.3, 2.2);
        colorA = nearA;
        colorB = nearB;
        sizeMin = 0.02;
        sizeMax = 0.055;
        opacity = randomRange(random, 0.25, 0.45);
        speedBase = 0.12;
        driftBase = 0.08;
      }

      const halfHeight = view.tanHalfFov * (view.cameraZ - z);
      const x = randomRange(
        random,
        -halfHeight * view.aspect * 1.08,
        halfHeight * view.aspect * 1.08,
      );
      const y = randomRange(
        random,
        -halfHeight * 1.08,
        halfHeight * 1.08,
      );

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const color = colorA.clone().lerp(colorB, random());
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;

      sizes[i] = randomRange(random, sizeMin, sizeMax);
      phases[i] = randomRange(random, 0, Math.PI * 2);
      speeds[i] = speedBase + randomRange(random, 0, 0.05);
      drifts[i] = driftBase + randomRange(random, 0, 0.04);
      opacities[i] = opacity;
      seeds[i] = randomRange(random, 0, 1);
    }

    geometry.setAttribute('aPosition', new InstancedBufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new InstancedBufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new InstancedBufferAttribute(speeds, 1));
    geometry.setAttribute('aDrift', new InstancedBufferAttribute(drifts, 1));
    geometry.setAttribute('aOpacity', new InstancedBufferAttribute(opacities, 1));
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));

    this.geometry = geometry;
    this.material = new ShaderMaterial({
      vertexShader: deepSpaceVertex,
      fragmentShader: `${noise}\n${deepSpaceFragment}`,
      uniforms: {
        uTime: { value: 0 },
        uWarp: { value: 0 },
        uWarpDir: { value: this.warpDir },
        uFocus: { value: this.focus },
        uTunnel: { value: 0 },
        uGather: { value: 0 },
        uOpacity: { value: 1 },
        uCyanHot: { value: new Color('#46d8df') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
  }

  setState(
    focus: Vector3,
    warp: number,
    warpDir: Vector2,
    tunnel: number,
    gather: number,
  ): void {
    this.focus.copy(focus);
    this.warpDir.copy(warpDir);
    this.material.uniforms.uWarp.value = warp;
    this.material.uniforms.uTunnel.value = tunnel;
    this.material.uniforms.uGather.value = gather;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }
}
