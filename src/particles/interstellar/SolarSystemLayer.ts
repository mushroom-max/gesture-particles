import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { buildSolarSystem } from './planetGeometry';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import solarVertex from './shaders/solarSystem.vert.glsl?raw';
import solarFragment from './shaders/solarSystem.frag.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

export interface SolarSystemState {
  push: number;
  gather: number;
  spread: number;
  detail: number;
  focusPlanet: number;
  warp: number;
  opacity: number;
}

/**
 * 程序化太阳系：水星→海王星、太阳日冕、土星环、轨道线与小行星带，
 * 每个天体都是球面粒子云而不是贴图球。前推会放大行星并揭示表面细节。
 */
export class SolarSystemLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number, density = 1) {
    const points = buildSolarSystem(density);
    const count = points.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const orbit = new Float32Array(count * 4);
    const planet = new Float32Array(count * 4);
    const flags = new Float32Array(count * 4);
    const misc = new Float32Array(count * 4);
    const trailOffsets = new Float32Array(count);

    points.forEach((point, index) => {
      positions[index * 3] = point.x;
      positions[index * 3 + 1] = point.y;
      positions[index * 3 + 2] = point.z;
      colors[index * 3] = point.r;
      colors[index * 3 + 1] = point.g;
      colors[index * 3 + 2] = point.b;
      orbit[index * 4] = point.orbitRadius;
      orbit[index * 4 + 1] = point.orbitAngle;
      orbit[index * 4 + 2] = point.orbitSpeed;
      orbit[index * 4 + 3] = point.orbitHeight;
      planet[index * 4] = point.orbitZ;
      planet[index * 4 + 1] = point.planetRadius;
      planet[index * 4 + 2] = point.tiltX;
      planet[index * 4 + 3] = point.tiltZ;
      flags[index * 4] = point.planetId;
      flags[index * 4 + 1] = point.atmosphere;
      flags[index * 4 + 2] = point.ring;
      flags[index * 4 + 3] = point.trail;
      misc[index * 4] = point.size;
      misc[index * 4 + 1] = point.detail;
      misc[index * 4 + 2] = point.spark;
      misc[index * 4 + 3] = point.seed;
      trailOffsets[index] = point.trailOffset;
    });

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
    this.geometry.setAttribute('aOrbit', new Float32BufferAttribute(orbit, 4));
    this.geometry.setAttribute('aPlanet', new Float32BufferAttribute(planet, 4));
    this.geometry.setAttribute('aFlags', new Float32BufferAttribute(flags, 4));
    this.geometry.setAttribute('aMisc', new Float32BufferAttribute(misc, 4));
    this.geometry.setAttribute(
      'aTrailOffset',
      new Float32BufferAttribute(trailOffsets, 1),
    );

    this.material = new ShaderMaterial({
      ...composeParticleShaders(solarVertex, solarFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uOpacity: { value: 1 },
        uDetail: { value: 0.55 },
        uPush: { value: 0 },
        uGather: { value: 0 },
        uSpread: { value: 0 },
        uWarp: { value: 0 },
        uFocusPlanet: { value: -1 },
        uFocus: { value: new Vector3() },
        uCold: { value: new Color('#b9d8e0') },
        uGold: { value: new Color('#ffe0a0') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 7;
  }

  setState(state: SolarSystemState): void {
    const uniforms = this.material.uniforms;
    uniforms.uPush.value = state.push;
    uniforms.uGather.value = state.gather;
    uniforms.uSpread.value = state.spread;
    uniforms.uDetail.value = state.detail;
    uniforms.uFocusPlanet.value = state.focusPlanet;
    uniforms.uWarp.value = state.warp;
    uniforms.uOpacity.value = state.opacity;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
    this.material.uniforms.uFocus.value.copy(context.focus);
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
