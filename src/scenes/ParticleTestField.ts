import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  LIVE_CONFIG,
  getQualityPreset,
  type GestureStateId,
  type QualityId,
  type QualityPreset,
  type SafeAreaInsets,
  type SceneModeId,
  type ThemeId,
} from '../config';
import type { GestureSnapshot } from '../gesture/GestureStateMachine';
import type { Vec2 } from '../handTracking/handTypes';
import { PARTICLE_FORCE_UNIFORM } from '../particles/particleEffects';
import { SpringPoint } from '../particles/SpringPoint';
import { TrailLayer } from '../particles/TrailLayer';
import type {
  FieldContext,
  HandFocusInput,
  HandGestureState,
} from '../particles/types';
import {
  BLOOM_LAYER,
  createTheme,
  type ParticleTheme,
  type ThemeView,
} from '../themes';
import type { ThemeGrading } from '../themes/Theme';
import { clamp, expSmooth, smoothstep } from '../utils/math';

const FOV = 50;
const CAMERA_Z = 6;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const HAND_GAP_FOR_SNAP = 0.6;
const HAND_STALE_AFTER = 0.5;
const POINTER_ACTIVE_FOR = 0.6;
const HAND_DEPTH_RANGE = 1.15;

const THEME_TRANSITION_SECONDS = 0.62;
/** 双手前推时，整个粒子场围绕手部焦点放大的比例。 */
const PUSH_FIELD_GAIN = 0.34;
const THEME_GROW_SCALE = 0.9;
const THEME_EXPAND_SCALE = 1.16;
/** 过渡期间用它占位，判断主题这一帧有没有自己写入 uOpacity。 */
const FADE_SENTINEL = -1;

/** 主题没有提供 grading 时的兜底，也是首帧的初值。 */
const DEFAULT_GRADING: ThemeGrading = {
  exposure: 1.0,
  bloomStrength: 0.7,
  bloomRadius: 0.46,
  bloomThreshold: 0.12,
  vignette: 0.34,
  aberration: 0.0016,
  grain: 0.012,
  accent: '#ffe3b2',
  cameraDrift: 0.018,
};

interface FadeCarrier {
  material: THREE.ShaderMaterial;
  intrinsicOpacity: number;
}

interface ThemeRuntime {
  theme: ParticleTheme;
  group: THREE.Group;
  fadeCarriers: FadeCarrier[];
  sizeCarriers: THREE.ShaderMaterial[];
}

/**
 * 渲染舞台 + 手势输入。具体内容由主题填充。
 *
 * 主题切换时新旧两个主题短暂共存：
 * 旧主题继续演化并向外交散、淡出；新主题从略小的尺度与零透明度长出来。
 */
export class ParticleTestField {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bloomComposer: EffectComposer;
  private readonly finalComposer: EffectComposer;
  private readonly mixPass: ShaderPass;
  private readonly cinematicPass: ShaderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly trail = new TrailLayer();
  private readonly trailHot = new THREE.Color(DEFAULT_GRADING.accent);
  private readonly trailCool = new THREE.Color('#6f86c8');
  private readonly trailCoolBase = new THREE.Color('#6f86c8');

  private lens = 0;
  private lensHold = 0;
  private lensEnabled = true;
  private readonly lensCenter = new THREE.Vector2(0.5, 0.5);
  private readonly lensProjected = new THREE.Vector3();

  private gradingCurrent: ThemeGrading = { ...DEFAULT_GRADING };
  private gradingTarget: ThemeGrading = { ...DEFAULT_GRADING };
  private readonly flashColor = new THREE.Color(DEFAULT_GRADING.accent);
  private flash = 0;

  private quality: QualityPreset;
  private currentTheme: ThemeRuntime;
  private outgoingTheme: ThemeRuntime | null = null;
  private readonly transitionFocus = new THREE.Vector3();
  private transitionElapsed = THEME_TRANSITION_SECONDS;

  /** 进入一幕时的“成器”进度；1 表示已经完整成形。 */
  private assembly = 1;
  private assemblyElapsed = 0;
  private assemblyDuration = 0;

  private readonly spring = new SpringPoint();
  private readonly focus = new THREE.Vector3();
  private readonly focusVelocity = new THREE.Vector3();
  private readonly parallax = new THREE.Vector2();
  private readonly outgoingFocus = new THREE.Vector3();
  private readonly outgoingVelocity = new THREE.Vector3();
  private readonly zeroParallax = new THREE.Vector2();
  private readonly cameraBase = new THREE.Vector3(0, 0, CAMERA_Z);

  private time = 0;
  private aspect = 1;
  private pixelRatio = 1;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private sceneMode: SceneModeId = 'live';
  private fieldScaleCurrent = 1;
  private safeInsets: SafeAreaInsets = {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };

  private handPresent = false;
  private lastHandAt = -Infinity;
  private pointerUntil = -Infinity;
  private gestureState: GestureStateId = 'idle';
  private particleForce = 0;
  private impact = 0;
  private pendingGather = false;
  private pendingRelease = false;
  private pendingSwipe = false;
  private pendingPush = false;
  private pendingPull = false;
  private shake = 0;
  private lastFingerCount = 0;

  private readonly handTarget: HandGestureState = {
    present: false,
    openness: 0,
    fingerCount: 0,
    fingerSpread: 0,
    palmAngle: 0,
    palmDepth: 0,
    push: 0,
    pull: 0,
    twoHandDistance: 0,
    speed: 0,
  };
  private readonly handCurrent: HandGestureState = { ...this.handTarget };
  private readonly idleHand: HandGestureState = { ...this.handTarget };

  constructor(
    host: HTMLElement,
    initialThemeId: ThemeId,
    initialQualityId: QualityId,
  ) {
    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;
    this.aspect = Math.max(width, 1) / Math.max(height, 1);
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.quality = getQualityPreset(initialQualityId);
    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.quality.maxPixelRatio,
    );
    this.fieldScaleCurrent = this.modeFieldScale();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    // 实拍叠加模式需要透明画布；虚拟 3D 模式会在 setSceneMode 里切回不透明黑。
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'scene-canvas';
    host.replaceChildren(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(FOV, this.aspect, 0.1, 100);
    this.camera.position.set(0, 0, CAMERA_Z);
    this.camera.lookAt(0, 0, 0);

    this.trail.object.layers.enable(BLOOM_LAYER);
    this.scene.add(this.trail.object);

    this.bloomComposer = new EffectComposer(this.renderer);
    this.bloomComposer.renderToScreen = false;
    this.bloomComposer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.quality.bloom.strength,
      this.quality.bloom.radius,
      this.quality.bloom.threshold,
    );
    this.bloomComposer.addPass(this.bloomPass);

    this.finalComposer = new EffectComposer(this.renderer);
    this.finalComposer.addPass(new RenderPass(this.scene, this.camera));

    this.mixPass = new ShaderPass(
      {
        uniforms: {
          baseTexture: { value: null },
          bloomTexture: { value: null },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D baseTexture;
          uniform sampler2D bloomTexture;
          varying vec2 vUv;
          void main() {
            vec4 base = texture2D(baseTexture, vUv);
            vec4 bloom = texture2D(bloomTexture, vUv);
            float alpha = clamp(base.a + bloom.a, 0.0, 1.0);
            gl_FragColor = vec4(base.rgb + bloom.rgb, alpha);
          }
        `,
      },
      'baseTexture',
    );
    this.finalComposer.addPass(this.mixPass);

    this.cinematicPass = new ShaderPass(
      {
        uniforms: {
          tDiffuse: { value: null },
          uTime: { value: 0 },
          uAberration: { value: 0.0016 },
          uVignette: { value: 0.34 },
          uGrain: { value: 0.012 },
          uFlash: { value: 0 },
          uFlashColor: { value: new THREE.Color('#ffe3b2') },
          uLens: { value: 0 },
          uLensCenter: { value: new THREE.Vector2(0.5, 0.5) },
          uLensRadius: { value: 0.12 },
          uLensZoom: { value: 1.7 },
          uLensAspect: { value: 1 },
          uLensColor: { value: new THREE.Color('#ffe3b2') },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uTime;
          uniform float uAberration;
          uniform float uVignette;
          uniform float uGrain;
          uniform float uFlash;
          uniform vec3 uFlashColor;
          uniform float uLens;
          uniform vec2 uLensCenter;
          uniform float uLensRadius;
          uniform float uLensZoom;
          uniform float uLensAspect;
          uniform vec3 uLensColor;
          varying vec2 vUv;

          float hash12(vec2 p) {
            p = fract(p * vec2(443.897, 441.423));
            p += dot(p, p.yx + 19.19);
            return fract((p.x + p.y) * p.x);
          }

          void main() {
            vec2 centered = vUv - 0.5;
            float radius = length(centered);
            vec4 base = texture2D(tDiffuse, vUv);

            // 很轻的径向色散，只在画面边缘明显。
            float aberration = uAberration * (0.4 + radius * radius * 2.2);
            vec2 offset = centered * aberration;
            float red = texture2D(tDiffuse, vUv + offset).r;
            float blue = texture2D(tDiffuse, vUv - offset).b;

            vec3 color = vec3(red, base.g, blue);

            // 停住时出现的观微镜：圆心附近按 1/uLensZoom 放大，
            // 只做屏幕空间采样，不改变任何粒子位置。
            vec2 lensDelta = vUv - uLensCenter;
            float lensDistance = length(
              vec2(lensDelta.x * uLensAspect, lensDelta.y)
            );
            float lensMask =
              1.0 - smoothstep(uLensRadius * 0.82, uLensRadius, lensDistance);
            vec2 lensUv = clamp(
              uLensCenter + lensDelta / uLensZoom,
              vec2(0.0),
              vec2(1.0)
            );
            vec3 lensColor = texture2D(tDiffuse, lensUv).rgb;
            color = mix(color, lensColor, lensMask * uLens);

            float lensRim =
              smoothstep(uLensRadius * 0.9, uLensRadius, lensDistance) *
              (1.0 - smoothstep(uLensRadius, uLensRadius * 1.05, lensDistance));
            color += uLensColor * lensRim * uLens * 0.3;

            float vignette = 1.0 - smoothstep(0.34, 0.82, radius);
            color *= mix(1.0, vignette, uVignette);
            color *= mix(vec3(1.0), vec3(0.98, 1.0, 1.035), 0.5);

            vec2 grainCell = gl_FragCoord.xy + floor(uTime * 24.0);
            float grain = (hash12(grainCell) - 0.5) * uGrain;
            color += grain;

            // 切幕时的一次短曝光：中心几乎不变，边缘先亮起来，
            // 像墨在水里扩散，而不是整屏闪白。
            float flashFalloff = pow(max(0.0, 1.0 - radius), 2.6);
            color += uFlashColor * uFlash * flashFalloff * 0.12;

            gl_FragColor = vec4(max(color, 0.0), base.a);
          }
        `,
      },
      'tDiffuse',
    );

    this.finalComposer.addPass(this.cinematicPass);
    this.finalComposer.addPass(new OutputPass());

    this.currentTheme = this.createThemeRuntime(initialThemeId);
    this.gradingTarget = {
      ...(this.currentTheme.theme.grading ?? DEFAULT_GRADING),
    };
    this.gradingCurrent = { ...this.gradingTarget };
    this.flashColor.set(this.gradingTarget.accent);
    this.syncTrailPalette();
    this.resize(width, height);
    this.applyModeTuning();
  }

  setTheme(themeId: ThemeId, pulse = false): void {
    if (this.currentTheme.theme.id === themeId) {
      return;
    }

    this.beginThemeTransition(themeId);
    this.syncGradingTarget();

    if (pulse) {
      this.flash = 1;
      this.flashColor.set(this.gradingTarget.accent);
    }
  }

  /**
   * 让当前主题从“胚体”长成完整画面。
   * 只驱动视觉乘数，不改变任何手势输入或状态机。
   */
  playAssembly(duration = 2.8): void {
    this.assemblyDuration = Math.max(duration, 0.01);
    this.assemblyElapsed = 0;
    this.assembly = 0;
  }

  /** 调试用：确认成器进度是否按真实时间推进。 */
  debugState(): {
    assembly: number;
    elapsed: number;
    duration: number;
  } {
    return {
      assembly: this.assembly,
      elapsed: this.assemblyElapsed,
      duration: this.assemblyDuration,
    };
  }

  debugLens(): { lens: number; hold: number; enabled: boolean } {
    return {
      lens: this.lens,
      hold: this.lensHold,
      enabled: this.lensEnabled,
    };
  }

  /**
   * 切换画质档位：更新 DPR / Bloom，然后重建当前主题的粒子池。
   * 旧池通过现有的主题过渡淡出，不会在渲染循环里同步析构卡住。
   */
  setQuality(qualityId: QualityId): void {
    if (this.quality.id === qualityId) {
      return;
    }

    this.quality = getQualityPreset(qualityId);
    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.quality.maxPixelRatio,
    );

    this.beginThemeTransition(this.currentTheme.theme.id);
    this.syncGradingTarget();
    this.resize(this.viewportWidth, this.viewportHeight);
    this.applyModeTuning();
  }

  private syncGradingTarget(): void {
    this.gradingTarget = {
      ...(this.currentTheme.theme.grading ?? DEFAULT_GRADING),
    };
  }

  private beginThemeTransition(themeId: ThemeId): void {
    if (this.outgoingTheme) {
      this.disposeThemeRuntime(this.outgoingTheme);
      this.outgoingTheme = null;
    }

    this.transitionFocus.copy(this.focus);
    // 新主题需要重新接收当前手指数，避免切换主题后阵形/花种停留在默认值。
    this.lastFingerCount = 0;
    this.outgoingTheme = this.currentTheme;
    this.currentTheme = this.createThemeRuntime(themeId);

    this.applyGroupTransform(
      this.currentTheme.group,
      this.fieldScaleCurrent * this.pushScale() * THEME_GROW_SCALE,
      this.transitionFocus,
      0.12,
    );
    this.transitionElapsed = 0;
  }

  setSceneMode(mode: SceneModeId): void {
    if (this.sceneMode === mode) {
      return;
    }

    this.sceneMode = mode;
    const opaque = mode === 'virtual';

    this.scene.background = opaque ? new THREE.Color(0x000000) : null;
    this.renderer.setClearColor(0x000000, opaque ? 1 : 0);
    this.applyModeTuning();
  }

  setSafeAreaInsets(insets: SafeAreaInsets): void {
    this.safeInsets = { ...insets };
  }

  /**
   * 接收状态机快照。持续状态写进下一帧 context，瞬时事件留到 update 里
   * 用当前焦点和速度派发给主题。
   */
  setGesture(snapshot: GestureSnapshot, hand: HandGestureState): void {
    this.gestureState = snapshot.state;
    this.pendingGather ||= snapshot.enteredGather;
    this.pendingRelease ||= snapshot.enteredRelease;
    this.pendingSwipe ||= snapshot.enteredSwipe;
    this.pendingPush ||= snapshot.enteredPush;
    this.pendingPull ||= snapshot.enteredPull;

    this.handTarget.present = hand.present;
    this.handTarget.openness = hand.openness;
    this.handTarget.fingerCount = hand.fingerCount;
    this.handTarget.fingerSpread = hand.fingerSpread;
    this.handTarget.palmAngle = hand.palmAngle;
    this.handTarget.palmDepth = hand.palmDepth;
    this.handTarget.push = snapshot.push;
    this.handTarget.pull = snapshot.pull;
    this.handTarget.twoHandDistance = hand.twoHandDistance;
    this.handTarget.speed = hand.speed;

    if (snapshot.enteredPush) {
      this.requestShake(0.42);
      this.impact = 1;
    }
  }

  private requestShake = (amount: number): void => {
    this.shake = Math.max(this.shake, amount);
  };

  setHandFocus(input: HandFocusInput | null): void {
    const now = performance.now() / 1000;

    if (!input) {
      this.handPresent = false;
      return;
    }

    const wasPresent =
      this.handPresent && now - this.lastHandAt <= HAND_GAP_FOR_SNAP;

    this.handPresent = true;
    this.lastHandAt = now;

    const focusPoint = input.secondPalm
      ? {
          x: (input.palm.x + input.secondPalm.x) * 0.5,
          y: (input.palm.y + input.secondPalm.y) * 0.5,
        }
      : {
          x: input.point.x * 0.24 + input.palm.x * 0.76,
          y: input.point.y * 0.24 + input.palm.y * 0.76,
        };

    const palmDepth = input.secondPalmDepth == null
      ? input.palmDepth ?? 0
      : ((input.palmDepth ?? 0) + input.secondPalmDepth) * 0.5;
    const depth = clamp(
      palmDepth * 0.78 + (input.tipDepth ?? 0) * 0.22,
      -1,
      1,
    );
    const safeFocusPoint = this.clampFocusToSafeArea(focusPoint);
    const world = this.screenToWorld(
      safeFocusPoint,
      depth * HAND_DEPTH_RANGE,
    );

    this.spring.setTarget(world.x, world.y, world.z, !wasPresent);
  }

  setPointerFocus(point: Vec2): void {
    const now = performance.now() / 1000;
    const wasPresent = now < this.pointerUntil;
    const world = this.screenToWorld(this.clampFocusToSafeArea(point));

    this.handPresent = false;

    this.spring.setTarget(world.x, world.y, 0, !wasPresent);
    this.pointerUntil = now + POINTER_ACTIVE_FOR;
  }

  clearFocus(): void {
    this.handPresent = false;
    this.pointerUntil = -Infinity;
    this.gestureState = 'idle';
    this.pendingGather = false;
    this.pendingRelease = false;
    this.pendingSwipe = false;
    this.pendingPush = false;
    this.pendingPull = false;
    this.lastFingerCount = 0;
    this.particleForce = 0;
    this.impact = 0;
    PARTICLE_FORCE_UNIFORM.value = 0;
    this.handTarget.present = false;
    this.handTarget.openness = 0;
    this.handTarget.fingerCount = 0;
    this.handTarget.fingerSpread = 0;
    this.handTarget.palmDepth = 0;
    this.handTarget.push = 0;
    this.handTarget.pull = 0;
    this.handTarget.twoHandDistance = 0;
    this.handTarget.speed = 0;
    this.spring.clear();
    this.trail.clear();
    this.currentTheme.theme.reset?.();
    this.outgoingTheme?.theme.reset?.();
  }

  update(deltaSeconds: number): void {
    const delta = Math.min(Math.max(deltaSeconds, 0), 0.05);
    const now = performance.now() / 1000;
    this.time += delta;

    // 先推进调色，再让镜头和主题使用这一帧的值，避免切幕后镜头跳一下。
    this.updateGrading(delta);

    if (this.assembly < 1) {
      this.assemblyElapsed += delta;
      this.assembly = clamp(
        this.assemblyElapsed / this.assemblyDuration,
        0,
        1,
      );
    }

    if (this.handPresent && now - this.lastHandAt > HAND_STALE_AFTER) {
      this.handPresent = false;
    }

    const pointerActive = now < this.pointerUntil;
    const focusActive = this.handPresent || pointerActive;

    this.spring.update(delta);
    this.focus.set(
      this.spring.position.x,
      this.spring.position.y,
      this.spring.position.z,
    );
    this.focusVelocity.set(
      this.spring.velocity.x,
      this.spring.velocity.y,
      this.spring.velocity.z,
    );

    this.updateCamera(delta);
    this.updateLens(delta, focusActive);
    this.fieldScaleCurrent = expSmooth(
      this.fieldScaleCurrent,
      this.modeFieldScale(),
      delta,
      0.22,
    );

    this.parallax
      .set(-this.focusVelocity.x, -this.focusVelocity.y)
      .multiplyScalar(0.012);

    if (this.parallax.length() > 0.07) {
      this.parallax.setLength(0.07);
    }

    const planarSpeed = Math.hypot(
      this.focusVelocity.x,
      this.focusVelocity.y,
    );

    this.updateHandState(delta);

    // 只驱动粒子视觉尺寸：手速、前推强度和持续姿态共同决定力度，不参与手势判定。
    const speedForce = clamp(planarSpeed / 3.8, 0, 1);
    const stateForce =
      this.gestureState === 'gather'
        ? 0.5
        : this.gestureState === 'swipe'
          ? 0.75
          : this.gestureState === 'release'
            ? 0.35
            : 0;
    const forceTarget = clamp(
      Math.max(this.handCurrent.push, speedForce, stateForce),
      0,
      1,
    );

    this.particleForce = expSmooth(
      this.particleForce,
      forceTarget,
      delta,
      0.14,
    );
    PARTICLE_FORCE_UNIFORM.value = this.particleForce;

    if (this.pendingGather) {
      this.pendingGather = false;
      this.currentTheme.theme.onFist?.();
    }

    if (this.pendingRelease) {
      this.pendingRelease = false;
      this.currentTheme.theme.onOpen?.();
    }

    if (this.pendingSwipe) {
      this.pendingSwipe = false;
      this.currentTheme.theme.onSwipe?.({
        center: this.focus.clone(),
        velocity: this.focusVelocity.clone(),
        speed: planarSpeed,
      });
    }

    if (this.pendingPush) {
      this.pendingPush = false;
      this.currentTheme.theme.onPush?.();
    }

    if (this.pendingPull) {
      this.pendingPull = false;
      this.currentTheme.theme.onPull?.();
    }

    if (
      this.handCurrent.present &&
      this.handCurrent.fingerCount !== this.lastFingerCount
    ) {
      this.lastFingerCount = this.handCurrent.fingerCount;
      this.currentTheme.theme.onFingerCountChange?.(
        this.handCurrent.fingerCount,
      );
    } else if (!this.handCurrent.present) {
      this.lastFingerCount = 0;
    }

    const context: FieldContext = {
      time: this.time,
      delta,
      parallax: this.parallax,
      focus: this.focus,
      focusVelocity: this.focusVelocity,
      focusActive,
      gesture: this.gestureState,
      hand: this.handCurrent,
    };

    const transitioning = this.outgoingTheme !== null;

    this.trail.update(context);
    this.currentTheme.theme.setAssembly?.(this.assemblyEased());

    if (transitioning) {
      this.prepareFade(this.currentTheme);
    }
    this.currentTheme.theme.update(context);

    if (this.outgoingTheme) {
      this.outgoingFocus.copy(this.transitionFocus);
      this.outgoingVelocity.set(0, 0, 0);
      this.prepareFade(this.outgoingTheme);
      this.outgoingTheme.theme.update({
        time: this.time,
        delta,
        parallax: this.zeroParallax,
        focus: this.outgoingFocus,
        focusVelocity: this.outgoingVelocity,
        focusActive: false,
        gesture: 'idle',
        hand: this.idleHand,
      });

      this.advanceTransition(delta);
    } else {
      this.applyGroupTransform(
        this.currentTheme.group,
        this.fieldScaleCurrent * this.pushScale() * this.assemblyScale(),
        this.focus,
        0,
      );
    }
  }

  /** 连续手部量在渲染侧再做一次很短的平滑，避免主题层各自抖动。 */
  private updateHandState(delta: number): void {
    this.handCurrent.present = this.handTarget.present;
    this.handCurrent.fingerCount = this.handTarget.fingerCount;
    this.handCurrent.openness = expSmooth(
      this.handCurrent.openness,
      this.handTarget.present ? this.handTarget.openness : 0,
      delta,
      0.075,
    );
    this.handCurrent.fingerSpread = expSmooth(
      this.handCurrent.fingerSpread,
      this.handTarget.present ? this.handTarget.fingerSpread : 0,
      delta,
      0.11,
    );
    this.handCurrent.palmAngle = this.handTarget.palmAngle;
    this.handCurrent.palmDepth = expSmooth(
      this.handCurrent.palmDepth,
      this.handTarget.present ? this.handTarget.palmDepth : 0,
      delta,
      0.16,
    );
    this.handCurrent.push = expSmooth(
      this.handCurrent.push,
      this.handTarget.push,
      delta,
      0.1,
    );
    this.handCurrent.pull = expSmooth(
      this.handCurrent.pull,
      this.handTarget.pull,
      delta,
      0.12,
    );
    this.handCurrent.twoHandDistance = this.handTarget.twoHandDistance;
    this.handCurrent.speed = this.handTarget.speed;
  }

  private pushScale(): number {
    return 1 + this.handCurrent.push * PUSH_FIELD_GAIN;
  }

  private assemblyEased(): number {
    return smoothstep(0, 1, this.assembly);
  }

  private assemblyScale(): number {
    return 0.94 + this.assemblyEased() * 0.06;
  }

  render(): void {
    this.cinematicPass.uniforms.uTime.value = this.time;
    this.camera.layers.set(BLOOM_LAYER);
    this.bloomComposer.render();

    this.camera.layers.set(0);
    this.finalComposer.render();
  }

  resize(width: number, height: number): void {
    const safeWidth = Math.max(width, 1);
    const safeHeight = Math.max(height, 1);

    this.aspect = safeWidth / safeHeight;
    this.viewportWidth = safeWidth;
    this.viewportHeight = safeHeight;
    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.quality.maxPixelRatio,
    );

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(safeWidth, safeHeight, false);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();

    this.bloomComposer.setSize(safeWidth, safeHeight);
    this.finalComposer.setSize(safeWidth, safeHeight);
    this.mixPass.uniforms.bloomTexture.value =
      this.bloomComposer.renderTarget2.texture;

    this.currentTheme.theme.resize?.(this.aspect, this.pixelRatio);
    this.outgoingTheme?.theme.resize?.(this.aspect, this.pixelRatio);
    this.applyParticleSize(this.currentTheme);

    if (this.outgoingTheme) {
      this.applyParticleSize(this.outgoingTheme);
    }
  }

  dispose(): void {
    this.disposeThemeRuntime(this.currentTheme);

    if (this.outgoingTheme) {
      this.disposeThemeRuntime(this.outgoingTheme);
      this.outgoingTheme = null;
    }

    this.bloomComposer.dispose();
    this.finalComposer.dispose();
    this.trail.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private createThemeRuntime(themeId: ThemeId): ThemeRuntime {
    const theme = createTheme(themeId, this.themeView());
    const group = new THREE.Group();
    group.name = `theme-${themeId}`;

    for (const layer of theme.layers) {
      group.add(layer.object);
    }

    this.scene.add(group);
    theme.resize?.(this.aspect, this.pixelRatio);

    const runtime: ThemeRuntime = {
      theme,
      group,
      fadeCarriers: this.collectFadeCarriers(group),
      sizeCarriers: this.collectSizeCarriers(group),
    };

    this.applyParticleSize(runtime);
    return runtime;
  }

  private collectFadeCarriers(group: THREE.Group): FadeCarrier[] {
    const carriers: FadeCarrier[] = [];

    group.traverse((object) => {
      const material = (object as THREE.Mesh).material;

      if (!material) {
        return;
      }

      const materials = Array.isArray(material) ? material : [material];

      for (const item of materials) {
        if (!(item instanceof THREE.ShaderMaterial)) {
          continue;
        }

        const uniform = item.uniforms.uOpacity;

        if (!uniform || typeof uniform.value !== 'number') {
          continue;
        }

        carriers.push({
          material: item,
          intrinsicOpacity: uniform.value,
        });
      }
    });

    return carriers;
  }

  private collectSizeCarriers(group: THREE.Group): THREE.ShaderMaterial[] {
    const carriers: THREE.ShaderMaterial[] = [];

    group.traverse((object) => {
      const material = (object as THREE.Mesh).material;

      if (!material) {
        return;
      }

      const materials = Array.isArray(material) ? material : [material];

      for (const item of materials) {
        if (
          item instanceof THREE.ShaderMaterial &&
          typeof item.uniforms.uPixelRatio?.value === 'number'
        ) {
          carriers.push(item);
        }
      }
    });

    return carriers;
  }

  private applyParticleSize(runtime: ThemeRuntime): void {
    const scale = this.sceneMode === 'virtual'
      ? 1
      : LIVE_CONFIG.particleSizeScale;
    const pixelRatio = this.pixelRatio * scale;

    for (const material of runtime.sizeCarriers) {
      material.uniforms.uPixelRatio.value = pixelRatio;
    }
  }

  private applyModeTuning(): void {
    this.applyGrading();
    this.applyParticleSize(this.currentTheme);

    if (this.outgoingTheme) {
      this.applyParticleSize(this.outgoingTheme);
    }
  }

  /**
   * 每一帧把当前主题的调色缓慢推向目标主题。
   * 不直接切换，是为了切幕时曝光/雾感/暗角不会“啪”一下跳变。
   */
  private updateGrading(delta: number): void {
    this.impact = expSmooth(this.impact, 0, delta, 0.09);
    const current = this.gradingCurrent;
    const target = this.gradingTarget;

    current.exposure = expSmooth(current.exposure, target.exposure, delta, 0.5);
    current.bloomStrength = expSmooth(
      current.bloomStrength,
      target.bloomStrength,
      delta,
      0.55,
    );
    current.bloomRadius = expSmooth(
      current.bloomRadius,
      target.bloomRadius,
      delta,
      0.6,
    );
    current.bloomThreshold = expSmooth(
      current.bloomThreshold,
      target.bloomThreshold,
      delta,
      0.6,
    );
    current.vignette = expSmooth(current.vignette, target.vignette, delta, 0.7);
    current.aberration = expSmooth(
      current.aberration,
      target.aberration,
      delta,
      0.7,
    );
    current.grain = expSmooth(current.grain, target.grain, delta, 0.7);
    current.cameraDrift = expSmooth(
      current.cameraDrift,
      target.cameraDrift,
      delta,
      0.8,
    );

    this.flash *= Math.exp(-delta / 0.2);
    this.applyGrading();
  }

  private applyGrading(): void {
    const grading = this.gradingCurrent;

    this.renderer.toneMappingExposure = grading.exposure;
    this.bloomPass.strength =
      grading.bloomStrength *
      (this.sceneMode === 'virtual' ? 1 : LIVE_CONFIG.bloomScale) *
      (1 + this.impact * 0.18);
    this.bloomPass.radius = grading.bloomRadius;
    this.bloomPass.threshold = grading.bloomThreshold;

    const uniforms = this.cinematicPass.uniforms;
    uniforms.uVignette.value = grading.vignette;
    uniforms.uAberration.value = grading.aberration + this.impact * 0.005;
    uniforms.uGrain.value = grading.grain;
    uniforms.uFlash.value = this.flash;
    (uniforms.uFlashColor.value as THREE.Color).copy(this.flashColor);
    (uniforms.uLensColor.value as THREE.Color).copy(this.trailHot);

    this.syncTrailPalette();
  }

  /** 停住 1.1 秒后浮出的观微镜；移动或进入章节卡时立即退场。 */
  setLensEnabled(enabled: boolean): void {
    this.lensEnabled = enabled;

    if (!enabled) {
      this.lensHold = 0;
    }
  }

  isLensActive(): boolean {
    return this.lens > 0.35;
  }

  private updateLens(delta: number, focusActive: boolean): void {
    const speed = this.focusVelocity.length();
    const still = focusActive && this.lensEnabled && speed < 0.55;

    this.lensHold = still
      ? Math.min(1.6, this.lensHold + delta)
      : Math.max(0, this.lensHold - delta * 5);

    const target = this.lensHold > 1.1 ? 1 : 0;
    this.lens = expSmooth(this.lens, target, delta, 0.18);

    this.camera.updateMatrixWorld();
    this.lensProjected.copy(this.focus).project(this.camera);

    const targetX = clamp(this.lensProjected.x * 0.5 + 0.5, 0.08, 0.92);
    const targetY = clamp(this.lensProjected.y * 0.5 + 0.5, 0.12, 0.88);
    const follow = 1 - Math.exp(-delta / 0.08);
    this.lensCenter.x += (targetX - this.lensCenter.x) * follow;
    this.lensCenter.y += (targetY - this.lensCenter.y) * follow;

    const uniforms = this.cinematicPass.uniforms;
    uniforms.uLens.value = this.lens;
    (uniforms.uLensCenter.value as THREE.Vector2).copy(this.lensCenter);
    uniforms.uLensAspect.value = this.aspect;
  }

  private syncTrailPalette(): void {
    const themeId = this.currentTheme.theme.id;
    const opacity =
      themeId === 'swords' ? 0.58 : themeId === 'revival' ? 0.52 : 0.48;

    this.trailHot.set(this.gradingCurrent.accent);
    this.trailCool.copy(this.trailHot).lerp(this.trailCoolBase, 0.55);
    this.trail.setPalette(this.trailHot, this.trailCool, opacity);
  }

  /**
   * 过渡时先把 uOpacity 写成哨兵值，主题 update 若自行写入透明度，就能在这里读到
   * 新的“本征值”；没有写入的层保留上一帧记录的值，避免淡入淡出反复相乘。
   */
  private prepareFade(runtime: ThemeRuntime): void {
    for (const carrier of runtime.fadeCarriers) {
      carrier.material.uniforms.uOpacity.value = FADE_SENTINEL;
    }
  }

  private applyThemeFade(runtime: ThemeRuntime, fade: number): void {
    for (const carrier of runtime.fadeCarriers) {
      const current = carrier.material.uniforms.uOpacity.value as number;

      if (current >= 0) {
        carrier.intrinsicOpacity = current;
      }

      carrier.material.uniforms.uOpacity.value =
        carrier.intrinsicOpacity * clamp(fade, 0, 1);
    }
  }

  private advanceTransition(delta: number): void {
    this.transitionElapsed += delta;

    const t = clamp(
      this.transitionElapsed / THEME_TRANSITION_SECONDS,
      0,
      1,
    );
    const outT = smoothstep(0, 0.72, t);
    const inT = smoothstep(0.04, 0.7, t);
    const baseScale = this.fieldScaleCurrent * this.pushScale();

    if (this.outgoingTheme) {
      const scale = baseScale * (1 + (THEME_EXPAND_SCALE - 1) * outT);
      this.applyGroupTransform(
        this.outgoingTheme.group,
        scale,
        this.transitionFocus,
        -0.3 * outT,
      );
      this.applyThemeFade(this.outgoingTheme, 1 - outT);
    }

    const growScale =
      THEME_GROW_SCALE + (1 - THEME_GROW_SCALE) * inT;
    this.applyGroupTransform(
      this.currentTheme.group,
      baseScale * growScale * this.assemblyScale(),
      this.focus,
      0.12 * (1 - inT),
    );
    this.applyThemeFade(this.currentTheme, inT);

    if (t >= 1) {
      this.applyGroupTransform(
        this.currentTheme.group,
        baseScale * this.assemblyScale(),
        this.focus,
        0,
      );
      this.applyThemeFade(this.currentTheme, 1);

      if (this.outgoingTheme) {
        this.disposeThemeRuntime(this.outgoingTheme);
        this.outgoingTheme = null;
      }
    }
  }

  private applyGroupTransform(
    group: THREE.Group,
    scale: number,
    origin: THREE.Vector3,
    zOffset: number,
  ): void {
    group.scale.setScalar(scale);
    group.position.set(
      origin.x * (1 - scale),
      origin.y * (1 - scale),
      origin.z * (1 - scale) + zOffset,
    );
  }

  private modeFieldScale(): number {
    const portraitFactor = clamp(
      this.aspect / LIVE_CONFIG.portraitReferenceAspect,
      LIVE_CONFIG.portraitMinFactor,
      1,
    );

    // 竖屏时两种模式都需要把粒子场收进窄画幅，避免虫洞/剑阵横向被裁。
    if (this.sceneMode === 'virtual') {
      return 1.16 * portraitFactor;
    }

    return LIVE_CONFIG.fieldScale * portraitFactor;
  }

  private clampFocusToSafeArea(point: Vec2): Vec2 {
    if (this.sceneMode !== 'live') {
      return point;
    }

    const width = Math.max(this.viewportWidth, 1);
    const height = Math.max(this.viewportHeight, 1);
    const margin = LIVE_CONFIG.safeMargin;
    const left = (this.safeInsets.left + width * margin.left) / width;
    const right =
      1 - (this.safeInsets.right + width * margin.right) / width;
    const top = (this.safeInsets.top + height * margin.top) / height;
    const bottom =
      1 - (this.safeInsets.bottom + height * margin.bottom) / height;

    return {
      x: clamp(point.x, Math.min(left, right), Math.max(left, right)),
      y: clamp(point.y, Math.min(top, bottom), Math.max(top, bottom)),
    };
  }

  private updateCamera(delta: number): void {
    let targetX = 0;
    let targetY = 0;
    let targetZ = CAMERA_Z;

    if (this.sceneMode === 'virtual') {
      // 镜头轻微逆着手的移动方向偏移，让远近粒子自然产生视差；
      // z 轴做很慢的呼吸，避免正对平面的“贴纸感”。
      // drift 由主题提供：复苏更柔、星际更克制、剑阵更硬。
      const drift = this.gradingCurrent.cameraDrift;
      targetX =
        clamp(-this.focus.x * drift, -0.2, 0.2) +
        Math.sin(this.time * 0.13) * drift * 1.1;
      targetY =
        clamp(-this.focus.y * drift * 0.9, -0.16, 0.16) +
        Math.cos(this.time * 0.11) * drift * 0.8;
      targetZ =
        CAMERA_Z +
        Math.sin(this.time * 0.21) * 0.06 +
        Math.sin(this.time * 0.083 + 1.1) * 0.025;
    }

    const alpha = 1 - Math.exp(-delta / 0.9);
    this.cameraBase.x += (targetX - this.cameraBase.x) * alpha;
    this.cameraBase.y += (targetY - this.cameraBase.y) * alpha;
    this.cameraBase.z += (targetZ - this.cameraBase.z) * alpha;

    this.shake *= Math.exp(-delta / 0.2);
    const shake = this.shake;
    const shakeX =
      (Math.sin(this.time * 91.7) + Math.sin(this.time * 47.3) * 0.5) *
      0.055 *
      shake;
    const shakeY =
      (Math.cos(this.time * 83.1) + Math.sin(this.time * 39.7) * 0.5) *
      0.045 *
      shake;
    const shakeZ = Math.sin(this.time * 67.9) * 0.035 * shake;

    this.camera.position.set(
      this.cameraBase.x + shakeX,
      this.cameraBase.y + shakeY,
      this.cameraBase.z + shakeZ,
    );
    this.camera.lookAt(0, 0, 0);
  }

  private disposeThemeRuntime(runtime: ThemeRuntime): void {
    this.scene.remove(runtime.group);
    runtime.theme.dispose();
    runtime.group.clear();
  }

  private themeView(): ThemeView {
    return {
      aspect: this.aspect,
      pixelRatio: this.pixelRatio,
      tanHalfFov: TAN_HALF_FOV,
      cameraZ: CAMERA_Z,
      density: this.quality.particleDensity,
      backgroundDensity: this.quality.backgroundDensity,
      farDensity: this.quality.farDensity,
      requestShake: this.requestShake,
    };
  }

  private screenToWorld(
    point: Vec2,
    z = 0,
  ): { x: number; y: number; z: number } {
    const halfHeight = TAN_HALF_FOV * (CAMERA_Z - z);

    return {
      x: (point.x * 2 - 1) * halfHeight * this.aspect,
      y: (1 - point.y * 2) * halfHeight,
      z,
    };
  }
}
