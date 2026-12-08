import {
  AdditiveBlending,
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { FieldContext, ParticleLayer } from './types';
import backdropFragment from './shaders/backdrop.frag.glsl?raw';
import backdropVertex from './shaders/backdrop.vert.glsl?raw';

export type BackdropPattern = 'ink' | 'garden' | 'cosmos';

export interface BackdropPalette {
  colorA: string;
  colorB: string;
  accent: string;
  pattern: BackdropPattern;
  intensity: number;
  opacity: number;
}

/**
 * 全屏程序化底景。不是贴图，也不是静态图：
 * 用 FBM、流动噪声和星点/光尘在片元阶段实时生成，
 * 给三个主题各自的“空气感”，同时不抢前景粒子的层级。
 */
export class BackdropLayer implements ParticleLayer {
  readonly object: Mesh;
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly material: ShaderMaterial;
  private readonly focusUv = new Vector2(0.5, 0.5);
  private width = 1;
  private height = 1;
  private readonly tanHalfFov: number;
  private readonly cameraZ: number;

  constructor(
    view: {
      aspect: number;
      tanHalfFov: number;
      cameraZ: number;
    },
    palette: BackdropPalette,
  ) {
    this.tanHalfFov = view.tanHalfFov;
    this.cameraZ = view.cameraZ;
    this.material = new ShaderMaterial({
      vertexShader: backdropVertex,
      fragmentShader: backdropFragment,
      uniforms: {
        uTime: { value: 0 },
        uAspect: { value: view.aspect },
        uPattern: {
          value:
            palette.pattern === 'ink' ? 0 : palette.pattern === 'garden' ? 1 : 2,
        },
        uColorA: { value: new Color(palette.colorA) },
        uColorB: { value: new Color(palette.colorB) },
        uAccent: { value: new Color(palette.accent) },
        uIntensity: { value: palette.intensity },
        uOpacity: { value: palette.opacity },
        uParallax: { value: new Vector2() },
        uFocusUv: { value: this.focusUv },
        uFocus: { value: new Vector3() },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 0;
    this.object.position.z = -10;
    this.resize(view.aspect, 1);
  }

  update(context: FieldContext): void {
    this.material.uniforms.uTime.value = context.time;
    this.material.uniforms.uParallax.value.copy(context.parallax);
    this.material.uniforms.uFocus.value.copy(context.focus);
    this.focusUv.set(
      context.focus.x / Math.max(this.width, 0.001) + 0.5,
      context.focus.y / Math.max(this.height, 0.001) + 0.5,
    );
  }

  resize(aspect: number, _pixelRatio: number): void {
    const distance = this.cameraZ + 10;
    // 环绕时背景板会跟着转，留足余量避免露出黑边。
    this.height = 2 * this.tanHalfFov * distance * 3.2;
    this.width = this.height * aspect * 2.6;
    this.object.scale.set(this.width, this.height, 1);
    this.material.uniforms.uAspect.value = aspect;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }
}
