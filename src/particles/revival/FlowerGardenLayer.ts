import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { createRandom } from '../seededRandom';
import noise from '../shaders/noise.glsl?raw';
import type { FieldContext, ParticleLayer } from '../types';
import {
  FLOWER_INSTANCES,
  FLOWER_PART,
  FLOWER_SPECIES_COUNT,
  buildFlowerTemplate,
  type FlowerPoint,
  type FlowerSpecies,
} from './flowerGeometry';
import gardenDetailFragment from './shaders/flowerGardenDetail.frag.glsl?raw';
import gardenSurfaceFragment from './shaders/flowerGardenSurface.frag.glsl?raw';
import gardenVertex from './shaders/flowerGarden.vert.glsl?raw';
import { composeParticleShaders, particleUniforms } from '../particleEffects';

interface FlowerGardenState {
  blooms: readonly number[];
  detail: number;
  push: number;
  grow: number;
  wind: Vector2;
}

interface PackedPoint extends FlowerPoint {
  species: FlowerSpecies;
  flowerX: number;
  flowerY: number;
  flowerZ: number;
  flowerScale: number;
  flowerRotation: number;
  flowerPhase: number;
}

function isDetailPart(part: number): boolean {
  return (
    part === FLOWER_PART.PETAL_EDGE ||
    part === FLOWER_PART.VEIN ||
    part === FLOWER_PART.STAMEN ||
    part === FLOWER_PART.ANTHER ||
    part === FLOWER_PART.LEAF_VEIN ||
    part === FLOWER_PART.POLLEN ||
    part === FLOWER_PART.PISTIL
  );
}

/**
 * 花海主体：五种花（桃/樱/百合/彼岸/牡丹）都是程序化粒子几何，
 * 花瓣有开放/含苞两套局部坐标，顶点着色器按物种 bloom 连续插值。
 * 花蕊、叶脉、花瓣边缘单独放在加法层，前推时逐级显现。
 */
export class FlowerGardenLayer implements ParticleLayer {
  readonly object = new Group();
  private readonly surfaceGeometry: BufferGeometry;
  private readonly detailGeometry: BufferGeometry;
  private readonly surfaceMaterial: ShaderMaterial;
  private readonly detailMaterial: ShaderMaterial;
  private readonly wind = new Vector2();
  private readonly blooms = [0.3, 0.3, 0.3, 0.3, 0.3];

  constructor(_pixelRatio: number, density = 1) {
    const surface: PackedPoint[] = [];
    const detail: PackedPoint[] = [];
    const templateCache = new Map<FlowerSpecies, FlowerPoint[]>();

    for (const instance of FLOWER_INSTANCES) {
      let template = templateCache.get(instance.species);

      if (!template) {
        template = buildFlowerTemplate(
          instance.species,
          0x1a2b3c + instance.species * 971,
        );
        templateCache.set(instance.species, template);
      }

      const scale = instance.scale * 1.12 * (0.86 + density * 0.14);

      for (const point of template) {
        const packed: PackedPoint = {
          ...point,
          species: instance.species,
          flowerX: instance.x,
          flowerY: instance.y,
          flowerZ: instance.z,
          flowerScale: scale,
          flowerRotation: instance.rotation,
          flowerPhase: instance.phase,
        };

        if (isDetailPart(point.part)) {
          detail.push(packed);
        } else {
          surface.push(packed);
        }
      }
    }

    this.surfaceGeometry = createGeometry(surface, density);
    this.detailGeometry = createGeometry(detail, density);

    const commonUniforms = {
      ...particleUniforms(),
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uOpacity: { value: 1 },
      uAlphaScale: { value: 1 },
      uDetail: { value: 0.4 },
      uPush: { value: 0 },
      uScale: { value: 1 },
      uWind: { value: this.wind },
      uFocus: { value: new Vector3() },
      uBloom0: { value: 0.3 },
      uBloom1: { value: 0.3 },
      uBloom2: { value: 0.3 },
      uBloom3: { value: 0.3 },
      uBloom4: { value: 0.3 },
    };

    this.surfaceMaterial = new ShaderMaterial({
      ...composeParticleShaders(gardenVertex, gardenSurfaceFragment, noise),
      uniforms: { ...commonUniforms, uAlphaScale: { value: 0.72 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.detailMaterial = new ShaderMaterial({
      ...composeParticleShaders(gardenVertex, gardenDetailFragment, noise),
      uniforms: { ...commonUniforms, uOpacity: { value: 0.8 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    const surfacePoints = new Points(
      this.surfaceGeometry,
      this.surfaceMaterial,
    );
    surfacePoints.frustumCulled = false;
    surfacePoints.renderOrder = 12;

    const detailPoints = new Points(this.detailGeometry, this.detailMaterial);
    detailPoints.frustumCulled = false;
    detailPoints.renderOrder = 13;

    this.object.add(surfacePoints, detailPoints);
    this.object.frustumCulled = false;
  }

  setState(state: FlowerGardenState): void {
    const blooms = state.blooms;

    for (let i = 0; i < FLOWER_SPECIES_COUNT; i += 1) {
      this.blooms[i] = blooms[i] ?? 0.3;
    }

    const uniforms = this.surfaceMaterial.uniforms;
    const detailUniforms = this.detailMaterial.uniforms;

    uniforms.uDetail.value = state.detail;
    uniforms.uPush.value = state.push;
    uniforms.uScale.value = state.grow;
    uniforms.uWind.value.copy(state.wind);

    detailUniforms.uDetail.value = state.detail;
    detailUniforms.uPush.value = state.push;
    detailUniforms.uScale.value = state.grow;
    detailUniforms.uWind.value.copy(state.wind);

    uniforms.uBloom0.value = this.blooms[0];
    uniforms.uBloom1.value = this.blooms[1];
    uniforms.uBloom2.value = this.blooms[2];
    uniforms.uBloom3.value = this.blooms[3];
    uniforms.uBloom4.value = this.blooms[4];

    detailUniforms.uBloom0.value = this.blooms[0];
    detailUniforms.uBloom1.value = this.blooms[1];
    detailUniforms.uBloom2.value = this.blooms[2];
    detailUniforms.uBloom3.value = this.blooms[3];
    detailUniforms.uBloom4.value = this.blooms[4];
  }

  update(context: FieldContext): void {
    this.surfaceMaterial.uniforms.uTime.value = context.time;
    this.detailMaterial.uniforms.uTime.value = context.time;
    this.surfaceMaterial.uniforms.uFocus.value.copy(context.focus);
    this.detailMaterial.uniforms.uFocus.value.copy(context.focus);
  }

  resize(_aspect: number, pixelRatio: number): void {
    this.surfaceMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.detailMaterial.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    this.surfaceGeometry.dispose();
    this.detailGeometry.dispose();
    this.surfaceMaterial.dispose();
    this.detailMaterial.dispose();
    this.object.removeFromParent();
  }
}

function createGeometry(
  points: readonly PackedPoint[],
  density: number,
): BufferGeometry {
  const keepRatio = Math.max(0.58, Math.min(1, density));
  const random = createRandom(0x3d5f71 + points.length);
  const kept = points.filter(
    (point) =>
      point.part !== FLOWER_PART.PETAL ||
      random() < keepRatio,
  );
  const count = kept.length;
  const positions = new Float32Array(count * 3);
  const closed = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const misc = new Float32Array(count * 4);
  const misc2 = new Float32Array(count * 4);
  const flowerOffsets = new Float32Array(count * 3);
  const flower = new Float32Array(count * 3);

  kept.forEach((point, index) => {
    positions[index * 3] = point.x;
    positions[index * 3 + 1] = point.y;
    positions[index * 3 + 2] = point.z;
    closed[index * 3] = point.closedX;
    closed[index * 3 + 1] = point.closedY;
    closed[index * 3 + 2] = point.closedZ;
    colors[index * 3] = point.r;
    colors[index * 3 + 1] = point.g;
    colors[index * 3 + 2] = point.b;
    misc[index * 4] = point.size;
    misc[index * 4 + 1] = point.part;
    misc[index * 4 + 2] = point.stretch;
    misc[index * 4 + 3] = point.spark;
    misc2[index * 4] = point.detail;
    misc2[index * 4 + 1] = point.angle;
    misc2[index * 4 + 2] = point.species;
    misc2[index * 4 + 3] = point.seed;
    flowerOffsets[index * 3] = point.flowerX;
    flowerOffsets[index * 3 + 1] = point.flowerY;
    flowerOffsets[index * 3 + 2] = point.flowerZ;
    flower[index * 3] = point.flowerScale;
    flower[index * 3 + 1] = point.flowerRotation;
    flower[index * 3 + 2] = point.flowerPhase;
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aClosed', new Float32BufferAttribute(closed, 3));
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aMisc', new Float32BufferAttribute(misc, 4));
  geometry.setAttribute('aMisc2', new Float32BufferAttribute(misc2, 4));
  geometry.setAttribute(
    'aFlowerOffset',
    new Float32BufferAttribute(flowerOffsets, 3),
  );
  geometry.setAttribute('aFlower', new Float32BufferAttribute(flower, 3));

  return geometry;
}
