import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
} from 'three';
import { createRandom, randomRange } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import { scaledCount } from '../../utils/math';
import vineFragment from './shaders/revivalVine.frag.glsl?raw';
import vineVertex from './shaders/revivalVine.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

const VINE_COUNT = 5;
const SEGMENTS = 140;

interface VineConfig {
  baseAngle: number;
  baseRadius: number;
  phase: number;
  speed: number;
  height: number;
  curl: number;
  depth: number;
}

export class RevivalVineLayer implements ParticleLayer {
  readonly object: Points;
  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly vines: VineConfig[] = [];
  private readonly positions: Float32Array;
  private readonly alphas: Float32Array;
  private readonly sizes: Float32Array;
  private readonly seeds: Float32Array;
  private readonly colorMixes: Float32Array;
  private readonly positionAttribute: BufferAttribute;
  private readonly alphaAttribute: BufferAttribute;
  private readonly colorAttribute: BufferAttribute;
  private fieldScale = 1;

  constructor(pixelRatio: number, density = 1) {
    const random = createRandom(0x5a2e83);
    const vineCount = scaledCount(VINE_COUNT, density, 2);
    const count = vineCount * SEGMENTS;

    for (let v = 0; v < vineCount; v += 1) {
      this.vines.push({
        baseAngle: randomRange(random, 0, Math.PI * 2),
        baseRadius: randomRange(random, 0.3, 1.2),
        phase: randomRange(random, 0, 1),
        speed: randomRange(random, 0.022, 0.052),
        height: randomRange(random, 1.4, 2.2),
        curl: randomRange(random, 0.28, 0.55),
        depth: randomRange(random, -0.2, 0.2),
      });
    }

    this.positions = new Float32Array(count * 3);
    this.alphas = new Float32Array(count);
    this.sizes = new Float32Array(count);
    this.seeds = new Float32Array(count);
    this.colorMixes = new Float32Array(count);

    this.geometry = new BufferGeometry();
    this.positionAttribute = new BufferAttribute(this.positions, 3);
    this.alphaAttribute = new BufferAttribute(this.alphas, 1);
    this.colorAttribute = new BufferAttribute(this.colorMixes, 1);

    this.positionAttribute.setUsage(DynamicDrawUsage);
    this.alphaAttribute.setUsage(DynamicDrawUsage);
    this.colorAttribute.setUsage(DynamicDrawUsage);

    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setAttribute('aAlpha', this.alphaAttribute);
    this.geometry.setAttribute('aSize', new BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aSeed', new BufferAttribute(this.seeds, 1));
    this.geometry.setAttribute('aColorMix', this.colorAttribute);

    for (let i = 0; i < count; i += 1) {
      this.seeds[i] = randomRange(random, 0, 1);
    }

    this.material = new ShaderMaterial({
      ...composeParticleShaders(vineVertex, vineFragment, noise),
      uniforms: {
        ...particleUniforms(),
        uPixelRatio: { value: pixelRatio },
        uGreen: { value: new Color('#5f8f70') },
        uCream: { value: new Color('#c2d1a9') },
        uOpacity: { value: 0.54 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Points(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 12;
  }

  setFieldScale(scale: number): void {
    this.fieldScale = scale;
  }

  update(context: FieldContext): void {
    for (let v = 0; v < this.vines.length; v += 1) {
      const vine = this.vines[v];
      const front = ((context.time * vine.speed + vine.phase) % 1 + 1) % 1;
      const baseX =
        context.focus.x + Math.cos(vine.baseAngle) * vine.baseRadius * this.fieldScale;
      const baseY =
        context.focus.y + Math.sin(vine.baseAngle) * vine.baseRadius * 0.72 * this.fieldScale;
      const baseZ = context.focus.z + vine.depth;

      for (let s = 0; s < SEGMENTS; s += 1) {
        const index = v * SEGMENTS + s;
        const t = s / (SEGMENTS - 1);
        const age = (front - t + 1) % 1;
        const tailLength = 0.52;

        if (age > tailLength) {
          this.alphas[index] = 0;
          continue;
        }

        const brightness = 1 - age / tailLength;
        this.alphas[index] = Math.pow(brightness, 1.5) * 0.68;
        this.sizes[index] = 1.3 + brightness * 1.5;
        this.colorMixes[index] = Math.min(1, brightness * 0.9);

        const sway = (
          Math.sin(t * 4.4 + vine.phase * 6.28) +
          0.3 * Math.sin(t * 9.2 + vine.phase * 3.1)
        ) * vine.curl * (0.25 + t * 0.75);
        const depthSway = Math.cos(t * 4.0 + vine.phase * 5.1) * vine.curl * 0.7;
        const breeze =
          Math.sin(context.time * 0.12 + t * 2.0 + vine.phase * 6.28) *
          0.03 * (0.2 + t);

        this.positions[index * 3] = baseX + sway + breeze;
        this.positions[index * 3 + 1] = baseY + t * vine.height;
        this.positions[index * 3 + 2] = baseZ + depthSway;
      }
    }

    this.positionAttribute.needsUpdate = true;
    this.alphaAttribute.needsUpdate = true;
    this.colorAttribute.needsUpdate = true;
    this.geometry.getAttribute('aSize').needsUpdate = true;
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
