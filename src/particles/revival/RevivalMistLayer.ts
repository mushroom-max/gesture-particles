import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector2,
} from 'three';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import mistFragment from './shaders/revivalMist.frag.glsl?raw';
import mistVertex from './shaders/revivalMist.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

export class RevivalMistLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly parallax = new Vector2();
  private readonly aspect: number;

  constructor(
    view: {
      aspect: number;
      tanHalfFov: number;
      cameraZ: number;
      density?: number;
      backgroundDensity?: number;
    },
    pixelRatio: number,
  ) {
    this.aspect = view.aspect;
    const random = createRandom(0x6da143);
    const count = scaledCount(
      4000,
      view.backgroundDensity ?? view.density ?? 1,
      320,
    );
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const rises = new Float32Array(count);
    const sways = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorMixes = new Float32Array(count);
    const opacities = new Float32Array(count);
    const depthFactors = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const z = randomRange(random, -4.8, 1.2);
      positions[i * 3] = randomRange(random, -1.2, 1.2);
      positions[i * 3 + 1] = randomRange(random, 0, 2);
      positions[i * 3 + 2] = z;
      const large = random() < 0.28;
      sizes[i] = large
        ? randomRange(random, 5, 12)
        : randomRange(random, 1, 3.2);
      phases[i] = randomRange(random, 0, Math.PI * 2);
      rises[i] = randomRange(random, 0.002, 0.009);
      sways[i] = randomRange(random, 0.004, 0.024);
      seeds[i] = randomRange(random, 0, 1);
      colorMixes[i] = randomRange(random, 0, 1);
      opacities[i] = large
        ? randomRange(random, 0.04, 0.09)
        : randomRange(random, 0.09, 0.24);
      depthFactors[i] = 0.2 + ((z + 4.8) / 6) * 0.8;
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
    this.geometry.setAttribute('aRise', new Float32BufferAttribute(rises, 1));
    this.geometry.setAttribute('aSway', new Float32BufferAttribute(sways, 1));
    this.geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    this.geometry.setAttribute('aColorMix', new Float32BufferAttribute(colorMixes, 1));
    this.geometry.setAttribute('aOpacity', new Float32BufferAttribute(opacities, 1));
    this.geometry.setAttribute('aDepthFactor', new Float32BufferAttribute(depthFactors, 1));

    this.material = new ShaderMaterial({
      ...composeParticleShaders(mistVertex, mistFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uAspect: { value: this.aspect },
        uTanHalfFov: { value: view.tanHalfFov },
        uCameraZ: { value: view.cameraZ },
        uParallax: { value: this.parallax },
        uGreen: { value: new Color('#89ac8b') },
        uCream: { value: new Color('#f4eedf') },
        uOpacity: { value: 0.72 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
    this.parallax.copy(context.parallax);
  }

  resize(aspect: number, pixelRatio: number): void {
    this.material.uniforms.uAspect.value = aspect;
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }
}
