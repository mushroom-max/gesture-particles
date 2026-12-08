import {
  APP_CONFIG,
  DEFAULT_SCENE_MODE,
  DEFAULT_THEME,
  GESTURE_CONFIG,
  HAND_CONFIG,
  LIVE_CONFIG,
  POINTER_CONFIG,
  readStoredSceneMode,
  readStoredTheme,
  resolveInitialQuality,
  saveQualityOverride,
  saveSceneMode,
  saveTheme,
  type QualityId,
  type SceneModeId,
  type ThemeId,
} from './config';
import { CameraPreview } from './camera/CameraPreview';
import { CameraSource, CameraSourceError } from './camera/CameraSource';
import { AudioDirector } from './audio/AudioDirector';
import { ComboTracker } from './gesture/ComboTracker';
import { HandStateEstimator } from './handTracking/handMetrics';
import {
  HandTracker,
  HandTrackerError,
  HandTrackerLoadError,
} from './handTracking/HandTracker';
import {
  GestureStateMachine,
  type GestureSnapshot,
} from './gesture/GestureStateMachine';
import type { HandsFrame, TrackedHand, Vec2 } from './handTracking/handTypes';
import { ViewportMapper } from './handTracking/viewportMapper';
import { ParticleTestField } from './scenes/ParticleTestField';
import { AttractDirector } from './ui/AttractDirector';
import { ChapterCard } from './ui/ChapterCard';
import { DebugHud, type DebugSnapshot } from './ui/DebugHud';
import { GestureHints } from './ui/GestureHints';
import { GestureReticle } from './ui/GestureReticle';
import { SoundToggle } from './ui/SoundToggle';
import { StartGate } from './ui/StartGate';
import { readSafeAreaInsets } from './ui/safeArea';
import { TopBar } from './ui/TopBar';
import { clamp, expSmooth } from './utils/math';

type AppMode = 'idle' | 'starting' | 'camera' | 'pointer' | 'error';

class SceneStartupError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SceneStartupError';
  }
}

export class App {
  private readonly stage: HTMLElement;
  private readonly sceneHost: HTMLElement;
  private readonly cameraPreview: CameraPreview;
  private readonly camera = new CameraSource();
  private readonly tracker = new HandTracker({
    modelUrl: APP_CONFIG.mediaPipe.modelUrl,
    wasmBaseUrl: APP_CONFIG.mediaPipe.wasmBaseUrl,
  });
  private readonly mapper = new ViewportMapper();
  private readonly estimator = new HandStateEstimator();
  private readonly gestures = new GestureStateMachine();
  private readonly startGate: StartGate;
  private readonly hud: DebugHud;
  private readonly topBar: TopBar;
  private readonly gestureHints: GestureHints;
  private readonly reticle: GestureReticle;
  private readonly chapterCard: ChapterCard;
  private readonly audio: AudioDirector;
  private combo: ComboTracker | null = null;
  private completionTimer: number | null = null;

  private attract: AttractDirector | null = null;

  private sceneMode: SceneModeId = readStoredSceneMode() ?? DEFAULT_SCENE_MODE;
  private themeId: ThemeId = readStoredTheme() ?? DEFAULT_THEME;
  private previewThemeId: ThemeId = this.themeId;
  private qualityId: QualityId = resolveInitialQuality();
  private readonly debugEnabled = new URLSearchParams(window.location.search).has(
    'debug',
  );

  private scene: ParticleTestField | null = null;
  private mode: AppMode = 'idle';
  private runId = 0;
  private pausedByVisibility = false;

  private renderHandle: number | null = null;
  private lastTick = 0;
  private lastHudUpdate = 0;
  private fpsStart = 0;
  private fpsFrames = 0;
  private renderFps = 0;

  private detectionFrames = 0;
  private detectionFpsStart = 0;
  private detectionFps: number | null = null;

  private latestFrame: HandsFrame | null = null;
  private lastHandAt: number | null = null;
  private sessionStartedAt = 0;

  private pointerPosition: Vec2 = { x: 0.5, y: 0.5 };
  private pointerActive = false;
  private pointerId: number | null = null;
  private pointerBound = false;
  private pointerHintUntil = 0;
  private pointerInteracted = false;
  private pointerPressed = false;
  private pointerReleaseUntil = 0;
  private pointerSpeed = 0;
  private pointerLastAt = 0;
  private pointerPush = 0;
  private pointerFingerCount = 0;
  private lastGestureSnapshot: GestureSnapshot | null = null;
  private lastHintFingerCount = 0;

  constructor(root: HTMLElement) {
    this.stage = requireElement(root, '[data-stage]');
    this.sceneHost = requireElement(root, '[data-scene-layer]');
    const cameraHost = requireElement(root, '[data-camera-layer]');
    const gate = requireElement(root, '[data-gate]');
    const debug = requireElement(root, '[data-debug-hud]');
    const hint = requireElement(root, '[data-hand-hint]');
    const topBarRoot = requireElement(root, '[data-top-bar]');
    const hintToggleSlot = requireElement(root, '[data-hint-toggle-slot]');
    const soundToggleSlot = requireElement(root, '[data-sound-toggle-slot]');

    this.audio = new AudioDirector();
    new SoundToggle(soundToggleSlot, {
      muted: this.audio.isMuted,
      onToggle: (muted) => {
        this.audio.setMuted(muted);
      },
    });

    this.cameraPreview = new CameraPreview(cameraHost);
    this.hud = new DebugHud(debug, hint);
    this.topBar = new TopBar(topBarRoot, {
      mode: this.sceneMode,
      theme: this.themeId,
      quality: this.qualityId,
      onModeChange: (mode) => {
        this.sceneMode = mode;
        saveSceneMode(mode);
        this.applySceneMode();
      },
      onThemeChange: (theme) => {
        if (this.mode === 'camera' || this.mode === 'pointer') {
          this.beginAct(theme);
          return;
        }

        this.previewTheme(theme);
      },
      onQualityChange: (quality) => {
        this.qualityId = quality;
        saveQualityOverride(quality);
        this.scene?.setQuality(quality);
      },
    });
    this.gestureHints = new GestureHints(
      hintToggleSlot,
      this.stage,
      this.themeId,
    );
    this.startGate = new StartGate(gate, {
      onStart: (mode) => {
        this.audio.unlock();
        this.sceneMode = mode;
        saveSceneMode(mode);
        this.topBar.setMode(mode);
        this.applySceneMode();
        void this.startCamera();
      },
      onPointer: () => {
        this.audio.unlock();
        this.enterPointerMode();
      },
      onPreviewTheme: (theme) => {
        this.previewTheme(theme);
      },
    });
    this.reticle = new GestureReticle(this.stage);
    this.chapterCard = new ChapterCard(this.stage);

    this.stage.dataset.theme = this.themeId;
    this.startGate.setActiveTheme(this.themeId);
    this.stage.style.setProperty(
      '--live-particle-opacity',
      String(LIVE_CONFIG.particleOpacity),
    );
    this.mapper.setViewport(window.innerWidth, window.innerHeight);
    this.applySceneMode();
    this.bootAttract();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.debugEnabled) {
      (
        window as Window & {
          __gpDebug?: {
            seal: (theme: ThemeId) => void;
            resetSeals: () => void;
            state: () => {
              assembly: number;
              elapsed: number;
              duration: number;
            } | null;
            pointer: () => {
              pressed: boolean;
              push: number;
              mode: string;
            };
            lens: () => {
              lens: number;
              hold: number;
              enabled: boolean;
            } | null;
          };
        }
      ).__gpDebug = {
        seal: (theme) => {
          this.themeId = theme;
          this.completeCombo();
        },
        resetSeals: () => {
          this.startGate.resetSeals();
          this.combo = null;
        },
        state: () => this.scene?.debugState() ?? null,
        pointer: () => ({
          pressed: this.pointerPressed,
          push: this.pointerPush,
          mode: this.mode,
        }),
        lens: () => this.scene?.debugLens() ?? null,
      };
    }
  }

  /** 首屏点击某一幕后，只预览这一幕，不保存为正式选择。 */
  private previewTheme(theme: ThemeId): void {
    this.previewThemeId = theme;
    this.themeId = theme;
    this.combo = null;
    this.stage.dataset.theme = theme;
    this.topBar.setTheme(theme);
    this.gestureHints.setTheme(theme);
    this.startGate.setActiveTheme(theme);
    saveTheme(theme);

    try {
      this.ensureScene().setTheme(theme, true);
    } catch (error) {
      this.handleSessionError(error);
      return;
    }

    this.attract?.pin(theme);
  }

  /**
   * 进入一幕后统一入口：主题、成器、幕卡、声音和定式一起开始。
   * 只改视觉/交互层，不碰手势阈值与状态机。
   */
  private beginAct(theme: ThemeId): void {
    this.previewThemeId = theme;
    this.themeId = theme;
    this.stage.dataset.theme = theme;
    this.topBar.setTheme(theme);
    this.gestureHints.setTheme(theme);
    this.startGate.setActiveTheme(theme);
    saveTheme(theme);
    this.lastHintFingerCount = 0;

    const scene = this.scene;
    if (!scene) {
      this.combo = null;
      return;
    }

    scene.setTheme(theme, true);
    scene.playAssembly(2.8);
    this.chapterCard.show(theme);
    this.audio.setAct(theme);
    this.audio.cue('chapter');
    this.combo = this.startGate.hasSeal(theme)
      ? null
      : new ComboTracker(theme, performance.now() / 1000);
  }

  private completeCombo(): void {
    const theme = this.themeId;
    this.combo = null;

    const isNew = this.startGate.sealTheme(theme);
    if (!isNew) {
      return;
    }

    this.chapterCard.showSeal(theme);
    this.audio.cue('seal');

    if (this.startGate.areSealsComplete()) {
      if (this.completionTimer !== null) {
        window.clearTimeout(this.completionTimer);
      }

      this.completionTimer = window.setTimeout(() => {
        this.chapterCard.showComplete();
        this.completionTimer = null;
      }, 1400);
    }
  }

  private handleAttractAct(theme: ThemeId): void {
    if (this.mode === 'camera' || this.mode === 'pointer') {
      return;
    }

    this.previewThemeId = theme;
    this.themeId = theme;
    this.stage.dataset.theme = theme;
    this.topBar.setTheme(theme);
    this.startGate.setActiveTheme(theme);
  }

  private startAttract(): void {
    const scene = this.scene;

    if (!scene) {
      return;
    }

    if (!this.attract) {
      this.attract = new AttractDirector(scene, this.previewThemeId, {
        onAct: (theme) => {
          this.handleAttractAct(theme);
        },
      });
    }

    this.attract.start();
  }

  private stopAttract(): void {
    this.attract?.pause();
  }

  /**
   * 场景在首帧就绪，但导演只在“序幕”阶段运行；
   * 一旦用户进入体验，主渲染循环接管，导演停止。
   */
  private bootAttract(): void {
    try {
      const scene = this.ensureScene();
      scene.setTheme(this.previewThemeId);
      this.stage.dataset.theme = this.previewThemeId;
      this.startGate.setActiveTheme(this.previewThemeId);
      this.topBar.setTheme(this.previewThemeId);
      this.startAttract();
    } catch (error) {
      console.error('[App] Attract scene failed.', error);
      this.startGate.showError(
        '无法创建 3D 画面',
        '当前浏览器无法创建 WebGL 画面，请尝试更新浏览器，或使用支持 WebGL 的设备。',
      );
    }
  }

  /** 启动失败时回到序幕，而不是把用户留在纯黑页面上。 */
  private restoreAttract(): void {
    if (!this.scene) {
      return;
    }

    this.sceneMode = 'virtual';
    this.applySceneMode();
    this.topBar.setMode('virtual');
    this.themeId = this.previewThemeId;
    this.stage.dataset.theme = this.themeId;
    this.topBar.setTheme(this.themeId);
    this.scene.setTheme(this.themeId);
    this.gestureHints.setTheme(this.themeId);
    this.startGate.setActiveTheme(this.themeId);
    this.startGate.setVisible(true);
    this.chapterCard.hide();
    this.audio.setAct(null);
    this.combo = null;
    this.startAttract();
  }

  private applySceneMode(): void {
    this.stage.classList.toggle(
      'is-virtual-mode',
      this.sceneMode === 'virtual',
    );
    this.scene?.setSceneMode(this.sceneMode);
  }

  private updateSafeArea(): void {
    this.scene?.setSafeAreaInsets(readSafeAreaInsets());
  }

  private async startCamera(): Promise<void> {
    if (this.mode === 'starting') {
      return;
    }

    const runId = ++this.runId;
    this.mode = 'starting';
    this.stopRenderLoop();
    this.stopAttract();
    this.teardownSession();
    this.scene?.setSceneMode(this.sceneMode);
    this.startGate.showLoading('正在连接摄像头…');
    this.hud.hide();

    try {
      const scene = this.ensureScene();
      scene.clearFocus();

      await this.camera.start(this.cameraPreview.video);

      if (runId !== this.runId) {
        this.camera.stop();
        return;
      }

      const video = this.cameraPreview.video;
      this.cameraPreview.setVisible(true);
      this.mapper.setVideo(video.videoWidth, video.videoHeight);
      this.mapper.setViewport(window.innerWidth, window.innerHeight);
      scene.resize(window.innerWidth, window.innerHeight);

      this.startGate.showLoading('正在加载手部识别模型…');
      await this.tracker.init();

      if (runId !== this.runId) {
        this.camera.stop();
        this.tracker.stop();
        return;
      }

      // 如果加载期间切到了后台，先保持会话就绪但不启动识别/渲染，
      // 等页面可见后由 visibilitychange 恢复。
      if (this.pausedByVisibility || document.hidden) {
        this.pausedByVisibility = true;
        this.mode = 'camera';
        this.startGate.hide();
        if (this.debugEnabled) {
          this.hud.show();
        }
        this.setChromeVisible(true);
        this.latestFrame = null;
        this.lastHandAt = null;
        this.detectionFps = null;
        this.detectionFrames = 0;
        this.gestures.reset();
        return;
      }

      this.detectionFrames = 0;
      this.detectionFpsStart = performance.now();
      this.detectionFps = null;
      this.latestFrame = null;
      this.lastHandAt = null;
      this.gestures.reset();
      this.sessionStartedAt = performance.now();

      this.startHandTracking(video);

      this.mode = 'camera';
      this.startGate.hide();
      this.gestureHints.setPointerMode(false);
      if (this.debugEnabled) {
        this.hud.show();
      }
      this.setChromeVisible(true);
      this.beginAct(this.themeId);
      this.gestureHints.showIntro();
      this.startRenderLoop();
    } catch (error) {
      if (runId !== this.runId) {
        return;
      }

      this.handleSessionError(error);
    }
  }

  private enterPointerMode(): void {
    this.runId += 1;
    this.stopRenderLoop();
    this.stopAttract();
    this.teardownSession();
    this.mode = 'pointer';
    this.gestures.reset();
    this.gestureHints.setPointerMode(true);

    // 指针模式没有摄像头，强制回到虚拟 3D，避免落在透明画布上。
    this.sceneMode = 'virtual';
    this.topBar.setMode('virtual');
    this.applySceneMode();

    this.pointerPosition = { x: 0.5, y: 0.5 };
    this.pointerActive = false;
    this.pointerId = null;
    this.pointerHintUntil = performance.now() + 3000;
    this.pointerInteracted = false;
    this.pointerPressed = false;
    this.pointerReleaseUntil = 0;
    this.pointerSpeed = 0;
    this.pointerLastAt = 0;
    this.pointerPush = 0;
    this.pointerFingerCount = 0;
    this.mapper.setViewport(window.innerWidth, window.innerHeight);

    try {
      const scene = this.ensureScene();
      scene.resize(window.innerWidth, window.innerHeight);
      scene.clearFocus();
    } catch (error) {
      this.handleSessionError(error);
      return;
    }

    this.sessionStartedAt = performance.now();
    this.startGate.hide();
    this.cameraPreview.setVisible(false);
    if (this.debugEnabled) {
      this.hud.show();
    }
    this.gestureHints.setHandPresent(false);
    this.setChromeVisible(true);
    this.beginAct(this.themeId);
    this.gestureHints.showIntro();
    this.bindPointer();
    this.stage.classList.add('is-pointer-mode');
    this.startRenderLoop();
  }

  private handleHands(hands: TrackedHand[], timestampMs: number): void {
    if (this.mode !== 'camera') {
      return;
    }

    const now = performance.now();
    this.detectionFrames += 1;

    const detectionElapsed = now - this.detectionFpsStart;
    if (detectionElapsed >= 1000) {
      this.detectionFps = (this.detectionFrames * 1000) / detectionElapsed;
      this.detectionFrames = 0;
      this.detectionFpsStart = now;
    }

    const frame = this.estimator.update(hands, this.mapper, timestampMs);
    this.latestFrame = frame;

    if (frame.hands.length > 0) {
      this.lastHandAt = timestampMs;
    }

    this.gestureHints.setHandPresent(frame.hands.length > 0);

    const primary = frame.primary;

    if (primary) {
      const second = frame.hands.find((hand) => hand !== primary);

      this.scene?.setHandFocus({
        point: primary.fingertips.index,
        palm: primary.palm,
        palmDepth: primary.palmDepth,
        tipDepth: primary.tipDepth,
        secondPalm: second?.palm ?? null,
        secondPalmDepth: second?.palmDepth ?? null,
      });
    } else {
      this.scene?.setHandFocus(null);
    }
  }

  private startHandTracking(video: HTMLVideoElement): void {
    this.tracker.start(video, {
      onHands: (hands, timestampMs) => {
        this.handleHands(hands, timestampMs);
      },
      onError: (error) => {
        this.handleTrackerError(error);
      },
    });
  }

  private handleTrackerError(error: Error): void {
    if (this.mode !== 'camera') {
      return;
    }

    console.error('[App] Hand tracker failed.', error);
    this.handleSessionError(error);
  }

  private handleSessionError(error: unknown): void {
    console.error('[App] Session failed.', error);

    this.mode = 'error';
    this.stopRenderLoop();
    this.teardownSession();
    this.hud.hide();
    this.restoreAttract();

    const { title, message } = describeError(error);
    this.startGate.showError(title, message);
  }

  private teardownSession(): void {
    this.tracker.stop();
    this.camera.stop();
    this.cameraPreview.reset();
    this.scene?.clearFocus();
    this.unbindPointer();
    this.stage.classList.remove('is-pointer-mode');

    this.latestFrame = null;
    this.lastHandAt = null;
    this.detectionFps = null;
    this.detectionFrames = 0;
    this.gestures.reset();
    this.estimator.reset();
    this.pointerActive = false;
    this.pointerId = null;
    this.pointerInteracted = false;
    this.pointerPressed = false;
    this.pointerReleaseUntil = 0;
    this.pointerSpeed = 0;
    this.pointerLastAt = 0;
    this.pointerPush = 0;
    this.pointerFingerCount = 0;
    this.lastGestureSnapshot = null;
    this.lastHintFingerCount = 0;
    this.chapterCard.hide();
    this.audio.setAct(null);
    this.combo = null;

    if (this.completionTimer !== null) {
      window.clearTimeout(this.completionTimer);
      this.completionTimer = null;
    }

    this.gestureHints.setHandPresent(false);
    this.gestureHints.setPointerMode(false);
    this.setChromeVisible(false);
    this.hud.hide();
  }

  private setChromeVisible(visible: boolean): void {
    this.topBar.setVisible(visible);
    this.gestureHints.setVisible(visible);
  }

  private ensureScene(): ParticleTestField {
    if (this.scene) {
      return this.scene;
    }

    try {
      this.scene = new ParticleTestField(
        this.sceneHost,
        this.themeId,
        this.qualityId,
      );
      this.scene.resize(window.innerWidth, window.innerHeight);
      this.scene.setSceneMode(this.sceneMode);
      this.updateSafeArea();
      return this.scene;
    } catch (error) {
      throw new SceneStartupError(
        '当前浏览器无法创建 WebGL 画面，请更换浏览器后重试。',
        { cause: error },
      );
    }
  }

  private startRenderLoop(): void {
    if (this.renderHandle !== null) {
      return;
    }

    const now = performance.now();
    this.lastTick = now;
    this.lastHudUpdate = 0;
    this.fpsStart = now;
    this.fpsFrames = 0;
    this.renderFps = 0;
    this.renderHandle = requestAnimationFrame(this.tick);
  }

  private stopRenderLoop(): void {
    if (this.renderHandle !== null) {
      cancelAnimationFrame(this.renderHandle);
      this.renderHandle = null;
    }
  }

  private readonly tick = (now: number): void => {
    this.renderHandle = null;

    const scene = this.scene;
    if (!scene) {
      return;
    }

    const deltaSeconds = Math.min(Math.max((now - this.lastTick) / 1000, 0), 0.05);
    this.lastTick = now;

    const frame = this.latestFrame;
    const primary = frame?.primary ?? null;
    const frameFresh =
      frame !== null &&
      now - frame.receivedAt <= GESTURE_CONFIG.handFrameFreshSeconds * 1000;
    const nowSeconds = now / 1000;

    let handVisible = false;
    let fist = 0;
    let openness = 0;
    let twoHandDistance: number | null = null;
    let twoHandDepth = 0;
    let twoHandDepthVelocity = 0;
    let speed = 0;
    let fingerCount = 0;
    let fingerSpread = 0;
    let palmAngle = 0;
    let palmDepth = 0;

    if (this.mode === 'camera' && primary !== null && frameFresh) {
      handVisible = true;
      fist = primary.fist;
      openness = primary.openness;
      twoHandDistance = frame?.twoHandDistance ?? null;
      twoHandDepth = frame?.twoHandDepth ?? 0;
      twoHandDepthVelocity = frame?.twoHandDepthVelocity ?? 0;
      speed = primary.speed;
      fingerCount = primary.fingerCount;
      fingerSpread = primary.fingerSpread;
      palmAngle = primary.palmAngle;
      palmDepth = frame?.twoHandDepth ?? primary.palmDepth;
    } else if (this.mode === 'pointer' && this.pointerInteracted) {
      handVisible = true;
      twoHandDistance = null;
      speed = this.pointerSpeed;

      if (this.pointerPressed) {
        fist = POINTER_CONFIG.pressedFist;
        openness = POINTER_CONFIG.pressedOpenness;
      } else if (nowSeconds < this.pointerReleaseUntil) {
        fist = POINTER_CONFIG.releasedFist;
        openness = POINTER_CONFIG.releasedOpenness;
      } else {
        fist = POINTER_CONFIG.neutralFist;
        openness = POINTER_CONFIG.neutralOpenness;
      }

      fingerCount = this.pointerPressed
        ? 0
        : this.pointerFingerCount > 0
          ? this.pointerFingerCount
          : nowSeconds < this.pointerReleaseUntil
            ? 5
            : 0;
      fingerSpread = this.pointerPressed
        ? 0
        : this.pointerFingerCount > 0
          ? 1
          : nowSeconds < this.pointerReleaseUntil
            ? 1
            : 0.35;
      twoHandDepth = this.pointerPush;
    }

    if (this.mode === 'pointer') {
      this.pointerSpeed *= Math.exp(
        -deltaSeconds / POINTER_CONFIG.speedDecayTauSeconds,
      );
      this.pointerPush *= Math.exp(
        -deltaSeconds / POINTER_CONFIG.pushDecayTauSeconds,
      );

      if (this.pointerPush < 0.002) {
        this.pointerPush = 0;
      }
    }

    const snapshot = this.gestures.update({
      handVisible,
      fist,
      openness,
      twoHandDistance,
      twoHandDepth,
      twoHandDepthVelocity,
      speed,
      now: nowSeconds,
      deltaSeconds,
    });
    this.lastGestureSnapshot = snapshot;

    if (this.combo) {
      const combo = this.combo.observe(snapshot, nowSeconds);

      if (combo.justCompleted) {
        this.completeCombo();
      }
    }

    if (snapshot.enteredPush) {
      this.audio.cue('push');
    }

    if (snapshot.enteredSwipe) {
      this.audio.cue('swipe');
    }

    scene.setGesture(snapshot, {
      present: handVisible,
      openness,
      fingerCount,
      fingerSpread,
      palmAngle,
      palmDepth,
      push: snapshot.push,
      pull: snapshot.pull,
      twoHandDistance: twoHandDistance ?? 0,
      speed,
    });

    this.gestureHints.setActive(
      snapshot.state,
      snapshot.push,
      fingerCount,
    );

    if (fingerCount > 0 && fingerCount !== this.lastHintFingerCount) {
      this.lastHintFingerCount = fingerCount;
      this.gestureHints.showFingerCount(this.themeId, fingerCount);
    } else if (fingerCount === 0) {
      this.lastHintFingerCount = 0;
    }

    const reticlePoint =
      this.mode === 'pointer' ? this.pointerPosition : primary?.fingertips.index;

    this.reticle.update({
      x: reticlePoint?.x ?? 0.5,
      y: reticlePoint?.y ?? 0.5,
      present:
        handVisible &&
        !this.chapterCard.isVisible &&
        !scene.isLensActive(),
      fist,
      openness,
      push: snapshot.push,
      state: snapshot.state,
      pointer: this.mode === 'pointer',
      deltaSeconds,
    });

    scene.setLensEnabled(!this.chapterCard.isVisible);

    // 指针模式下即使不移动，也保留最后一次位置，观微镜才能“停住”触发。
    if (this.mode === 'pointer' && this.pointerInteracted) {
      scene.setPointerFocus(this.pointerPosition);
    }

    scene.update(deltaSeconds);
    scene.render();

    this.fpsFrames += 1;
    if (now - this.fpsStart >= 500) {
      this.renderFps = (this.fpsFrames * 1000) / (now - this.fpsStart);
      this.fpsFrames = 0;
      this.fpsStart = now;
    }

    if (now - this.lastHudUpdate >= 100) {
      this.updateHud();
      this.lastHudUpdate = now;
    }

    this.updateNoHandHint(now);

    this.renderHandle = requestAnimationFrame(this.tick);
  };

  private updateHud(): void {
    if (this.mode === 'camera') {
      const frame = this.latestFrame;
      const primary = frame?.primary ?? null;

      const snapshot: DebugSnapshot = {
        source: 'camera',
        handCount: frame?.hands.length ?? 0,
        landmarkCount: primary?.landmarks.length ?? 0,
        palm: primary?.palm ?? null,
        indexTip: primary?.fingertips.index ?? null,
        fist: primary?.fist ?? null,
        openness: primary?.openness ?? null,
        speed: primary?.speed ?? null,
        direction: primary?.direction ?? null,
        twoHandDistance: frame?.twoHandDistance ?? null,
        fingerCount: primary?.fingerCount ?? 0,
        fingerSpread: primary?.fingerSpread ?? 0,
        push: this.lastGestureSnapshot?.push ?? 0,
        gesture: this.gestures.current,
        detectionFps: this.detectionFps,
        renderFps: this.renderFps,
      };

      this.hud.update(snapshot);
      return;
    }

    if (this.mode === 'pointer') {
      this.hud.update({
        source: 'pointer',
        handCount: 0,
        landmarkCount: 0,
        palm: this.pointerPosition,
        indexTip: this.pointerPosition,
        fist: null,
        openness: null,
        speed: null,
        direction: null,
        twoHandDistance: null,
        fingerCount: this.pointerFingerCount,
        fingerSpread: this.pointerPressed ? 0 : 1,
        push: this.lastGestureSnapshot?.push ?? 0,
        gesture: this.gestures.current,
        detectionFps: null,
        renderFps: this.renderFps,
      });
    }
  }

  private updateNoHandHint(now: number): void {
    if (this.chapterCard.isVisible) {
      this.hud.setHint(null);
      return;
    }

    if (this.mode === 'pointer') {
      this.hud.setHint(
        now < this.pointerHintUntil
          ? '拖动指针 · 按住聚拢 · 滚动前推 · 数字键 1–5 切换 · 停住观微'
          : null,
      );
      return;
    }

    if (this.mode !== 'camera') {
      this.hud.setHint(null);
      return;
    }

    const hasHand = (this.latestFrame?.hands.length ?? 0) > 0;

    if (hasHand) {
      this.hud.setHint(null);
      return;
    }

    const reference = this.lastHandAt ?? this.sessionStartedAt;
    const missingFor = now - reference;

    this.hud.setHint(
      missingFor > HAND_CONFIG.noHandHintDelayMs
        ? '未检测到手 · 请将手放入画面'
        : null,
    );
  }

  private bindPointer(): void {
    if (this.pointerBound) {
      return;
    }

    this.stage.addEventListener('pointerdown', this.onPointerDown);
    this.stage.addEventListener('pointermove', this.onPointerMove);
    this.stage.addEventListener('pointerup', this.onPointerUp);
    this.stage.addEventListener('pointercancel', this.onPointerUp);
    this.stage.addEventListener('contextmenu', this.onContextMenu);
    this.stage.addEventListener('wheel', this.onPointerWheel, { passive: false });
    window.addEventListener('keydown', this.onPointerKey);
    this.pointerBound = true;
  }

  private unbindPointer(): void {
    if (!this.pointerBound) {
      return;
    }

    this.stage.removeEventListener('pointerdown', this.onPointerDown);
    this.stage.removeEventListener('pointermove', this.onPointerMove);
    this.stage.removeEventListener('pointerup', this.onPointerUp);
    this.stage.removeEventListener('pointercancel', this.onPointerUp);
    this.stage.removeEventListener('contextmenu', this.onContextMenu);
    this.stage.removeEventListener('wheel', this.onPointerWheel);
    window.removeEventListener('keydown', this.onPointerKey);
    this.pointerBound = false;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.mode !== 'pointer') {
      return;
    }

    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    event.preventDefault();

    this.pointerActive = true;
    this.pointerId = event.pointerId;
    this.pointerPressed = true;
    this.pointerInteracted = true;
    this.pointerReleaseUntil = 0;
    this.stage.setPointerCapture?.(event.pointerId);
    this.updatePointer(event);
  };

  private readonly onContextMenu = (event: Event): void => {
    if (this.mode === 'pointer') {
      event.preventDefault();
    }
  };

  private readonly onPointerWheel = (event: WheelEvent): void => {
    if (this.mode !== 'pointer') {
      return;
    }

    event.preventDefault();
    this.pointerInteracted = true;
    this.pointerPush = clamp(
      this.pointerPush - event.deltaY * 0.0016,
      0,
      1,
    );
    this.pointerHintUntil = 0;
  };

  private readonly onPointerKey = (event: KeyboardEvent): void => {
    if (this.mode !== 'pointer' || !/^[1-5]$/.test(event.key)) {
      return;
    }

    this.pointerFingerCount = Number(event.key);
    this.pointerInteracted = true;
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.mode !== 'pointer') {
      return;
    }

    if (
      event.pointerType === 'mouse' ||
      (this.pointerActive && event.pointerId === this.pointerId)
    ) {
      this.updatePointer(event);
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.pointerId !== null && event.pointerId !== this.pointerId) {
      return;
    }

    const wasPressed = this.pointerPressed;
    this.pointerActive = false;
    this.pointerPressed = false;
    this.pointerId = null;

    if (wasPressed) {
      this.pointerReleaseUntil =
        performance.now() / 1000 + POINTER_CONFIG.releaseHoldSeconds;
    }

    if (this.stage.hasPointerCapture?.(event.pointerId)) {
      this.stage.releasePointerCapture(event.pointerId);
    }
  };

  private updatePointer(event: PointerEvent): void {
    const rect = this.stage.getBoundingClientRect();
    const position = {
      x: clamp((event.clientX - rect.left) / Math.max(rect.width, 1), 0, 1),
      y: clamp((event.clientY - rect.top) / Math.max(rect.height, 1), 0, 1),
    };
    const now = performance.now();
    const dt = Math.max((now - this.pointerLastAt) / 1000, 1 / 240);

    if (this.pointerLastAt > 0) {
      const dx = position.x - this.pointerPosition.x;
      const dy = position.y - this.pointerPosition.y;
      const rawSpeed = Math.hypot(dx, dy) / dt;

      this.pointerSpeed = expSmooth(
        this.pointerSpeed,
        Math.min(rawSpeed, POINTER_CONFIG.maxSpeed),
        dt,
        POINTER_CONFIG.speedSmoothingTauSeconds,
      );
    }

    this.pointerPosition = position;
    this.pointerLastAt = now;
    this.pointerInteracted = true;
    this.scene?.setPointerFocus(position);
    this.pointerHintUntil = 0;
  }

  private readonly handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.mapper.setViewport(width, height);

    const video = this.cameraPreview.video;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      this.mapper.setVideo(video.videoWidth, video.videoHeight);
    }

    this.scene?.resize(width, height);
    this.updateSafeArea();
  };

  private readonly handleVisibilityChange = (): void => {
    this.audio.setSuspended(document.hidden);

    if (document.hidden) {
      this.pauseForVisibility();
      return;
    }

    this.resumeFromVisibility();
  };

  private pauseForVisibility(): void {
    if (this.mode === 'idle' || this.mode === 'error') {
      this.pausedByVisibility = true;
      this.stopAttract();
      return;
    }

    if (
      this.mode !== 'starting' &&
      this.mode !== 'camera' &&
      this.mode !== 'pointer'
    ) {
      return;
    }

    this.pausedByVisibility = true;
    this.stopRenderLoop();
    this.tracker.stop();

    this.pointerActive = false;
    this.pointerId = null;
    this.pointerPressed = false;
    this.pointerReleaseUntil = 0;
    this.pointerSpeed = 0;
    this.pointerPush = 0;
    this.latestFrame = null;
    this.lastHandAt = null;
    this.detectionFps = null;
    this.detectionFrames = 0;
    this.gestures.reset();
  }

  private resumeFromVisibility(): void {
    if (!this.pausedByVisibility) {
      return;
    }

    this.pausedByVisibility = false;

    if (this.mode === 'idle' || this.mode === 'error') {
      this.startAttract();
      return;
    }

    if (this.mode === 'camera') {
      const video = this.cameraPreview.video;

      if (video.videoWidth > 0 && video.videoHeight > 0) {
        this.mapper.setVideo(video.videoWidth, video.videoHeight);
      }

      this.mapper.setViewport(window.innerWidth, window.innerHeight);
      this.scene?.resize(window.innerWidth, window.innerHeight);
      this.updateSafeArea();

      if (video.paused) {
        void video.play().catch((error: unknown) => {
          console.warn('[App] Camera resume play failed.', error);
        });
      }

      this.latestFrame = null;
      this.lastHandAt = null;
      this.sessionStartedAt = performance.now();
      this.detectionFrames = 0;
      this.detectionFpsStart = performance.now();
      this.detectionFps = null;
      this.gestures.reset();
      this.gestureHints.setHandPresent(false);
      this.startHandTracking(video);
      this.startRenderLoop();
      return;
    }

    if (this.mode === 'pointer') {
      this.startRenderLoop();
    }
  }
}

function requireElement<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}

function describeError(error: unknown): { title: string; message: string } {
  if (error instanceof CameraSourceError) {
    switch (error.code) {
      case 'permission':
        return { title: '摄像头权限被拒绝', message: error.message };
      case 'not-found':
        return { title: '没有找到摄像头', message: error.message };
      case 'busy':
        return { title: '摄像头不可用', message: error.message };
      case 'unsupported':
        return { title: '无法访问摄像头', message: error.message };
      case 'security':
        return { title: '摄像头被安全策略阻止', message: error.message };
      default:
        return { title: '摄像头启动失败', message: error.message };
    }
  }

  if (error instanceof HandTrackerLoadError) {
    return { title: '识别模型加载失败', message: error.message };
  }

  if (error instanceof HandTrackerError) {
    return { title: '识别中断', message: error.message };
  }

  if (error instanceof SceneStartupError) {
    return { title: '画面初始化失败', message: error.message };
  }

  return {
    title: '启动失败',
    message: '启动过程中出现未知问题，请重试，或使用指针模式继续。',
  };
}
