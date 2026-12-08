import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';
import { createInstancedQuad } from './quadGeometry';
import starCoreFragment from './shaders/starCore.frag.glsl?raw';
import starQuadVertex from './shaders/starQuad.vert.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer, StarDescriptor } from './types';

export class StarCoreLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;

  constructor(
    stars: readonly StarDescriptor[],
    view: { tanHalfFov: number; cameraZ: number; aspect: number },
  ) {
    const geometry = createInstancedQuad(stars.length);
    const positions = new Float32Array(stars.length * 3);
    const sizes = new Float32Array(stars.length);
    const phases = new Float32Array(stars.length);
    const speeds = new Float32Array(stars.length);
    const seeds = new Float32Array(stars.length);
    const colors = new Float32Array(stars.length * 3);

    stars.forEach((star, index) => {
      positions[index * 3] = star.position.x;
      positions[index * 3 + 1] = star.position.y;
      positions[index * 3 + 2] = star.position.z;
      sizes[index] = star.size;
      phases[index] = star.phase;
      speeds[index] = star.speed;
      seeds[index] = star.seed;
      colors[index * 3] = star.color.r;
      colors[index * 3 + 1] = star.color.g;
      colors[index * 3 + 2] = star.color.b;
    });

    geometry.setAttribute(
      'aPosition',
      new InstancedBufferAttribute(positions, 3),
    );
    geometry.setAttribute('aSize', new InstancedBufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new InstancedBufferAttribute(speeds, 1));
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
    geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));

    this.geometry = geometry;
    this.material = new ShaderMaterial({
      vertexShader: starQuadVertex,
      fragmentShader: `${noise}\n${starCoreFragment}`,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.15 },
        uAspect: { value: view.aspect },
        uTanHalfFov: { value: view.tanHalfFov },
        uCameraZ: { value: view.cameraZ },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 10;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
  }

  resize(aspect: number): void {
    this.material.uniforms.uAspect.value = aspect;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }
}
