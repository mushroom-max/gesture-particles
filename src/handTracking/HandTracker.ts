import type {
  HandLandmarker,
  HandLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { HAND_CONFIG } from '../config';
import {
  HAND_LANDMARK_COUNT,
  type Handedness,
  type TrackedHand,
} from './handTypes';
import { LandmarkSmoother } from './smoothing';

interface HandTrackerConfig {
  modelUrl: string;
  wasmBaseUrl: string;
}

interface HandTrackerCallbacks {
  onHands: (hands: TrackedHand[], timestampMs: number) => void;
  onError: (error: Error) => void;
}

interface SlotFilter {
  handedness: Handedness;
  lastSeenMs: number;
  smoother: LandmarkSmoother;
}

interface VideoFrameScheduler {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: unknown) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
}

export class HandTrackerLoadError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'HandTrackerLoadError';
  }
}

export class HandTrackerError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'HandTrackerError';
  }
}

/**
 * 负责 MediaPipe 生命周期与独立识别循环。
 * 对外只发送 21 点关键点数据，不暴露任何视频帧。
 */
export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private readonly filters = new Map<number, SlotFilter>();

  private video: HTMLVideoElement | null = null;
  private callbacks: HandTrackerCallbacks | null = null;
  private running = false;

  private videoFrameHandle: number | null = null;
  private timerHandle: number | null = null;

  private lastDetectAt = 0;
  private lastVideoTime = -1;
  private lastTimestamp = 0;
  private consecutiveFailures = 0;

  constructor(private readonly config: HandTrackerConfig) {}

  async init(): Promise<void> {
    if (this.landmarker) {
      return;
    }

    this.initPromise ??= this.loadLandmarker().catch((error: unknown) => {
      this.initPromise = null;
      throw error;
    });

    await this.initPromise;
  }

  start(video: HTMLVideoElement, callbacks: HandTrackerCallbacks): void {
    if (!this.landmarker) {
      throw new HandTrackerError('识别模型尚未初始化。');
    }

    this.stop();

    this.video = video;
    this.callbacks = callbacks;
    this.running = true;
    this.lastVideoTime = -1;
    this.lastDetectAt = 0;
    this.consecutiveFailures = 0;

    const scheduler = video as unknown as VideoFrameScheduler;

    if (typeof scheduler.requestVideoFrameCallback === 'function') {
      const tick = (): void => {
        if (!this.running) {
          return;
        }

        this.tryDetect();
        this.videoFrameHandle = scheduler.requestVideoFrameCallback?.(tick) ?? null;
      };
      this.videoFrameHandle = scheduler.requestVideoFrameCallback(tick);
      return;
    }

    const tick = (): void => {
      if (!this.running) {
        return;
      }

      this.tryDetect();
      this.timerHandle = window.setTimeout(tick, 1000 / 60);
    };
    tick();
  }

  stop(): void {
    this.running = false;

    if (this.videoFrameHandle !== null) {
      const scheduler = this.video as unknown as VideoFrameScheduler | null;
      scheduler?.cancelVideoFrameCallback?.(this.videoFrameHandle);
      this.videoFrameHandle = null;
    }

    if (this.timerHandle !== null) {
      window.clearTimeout(this.timerHandle);
      this.timerHandle = null;
    }

    this.video = null;
    this.callbacks = null;
  }

  close(): void {
    this.stop();
    this.filters.clear();
    this.landmarker?.close();
    this.landmarker = null;
    this.initPromise = null;
  }

  private async loadLandmarker(): Promise<void> {
    // MediaPipe 只在用户真正开启摄像头后加载，首屏不背这 ~600 kB。
    const vision = await import('@mediapipe/tasks-vision');
    let fileset;

    try {
      fileset = await vision.FilesetResolver.forVisionTasks(
        this.config.wasmBaseUrl,
      );
    } catch (error) {
      throw new HandTrackerLoadError(
        '识别引擎加载失败。请确认 public/mediapipe/wasm/ 下的文件完整。',
        { cause: error },
      );
    }

    const createLandmarker = (delegate: 'GPU' | 'CPU') =>
      vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: this.config.modelUrl,
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: HAND_CONFIG.numHands,
        minHandDetectionConfidence: HAND_CONFIG.minHandDetectionConfidence,
        minHandPresenceConfidence: HAND_CONFIG.minHandPresenceConfidence,
        minTrackingConfidence: HAND_CONFIG.minTrackingConfidence,
      });

    // 优先 GPU，失败后自动降级 CPU。
    try {
      this.landmarker = await createLandmarker('GPU');
      return;
    } catch (gpuError) {
      console.warn('[HandTracker] GPU delegate failed, falling back to CPU.', gpuError);
    }

    try {
      this.landmarker = await createLandmarker('CPU');
    } catch (cpuError) {
      throw new HandTrackerLoadError(
        '手部识别模型加载失败。请确认 public/mediapipe/models/hand_landmarker.task 存在。',
        { cause: cpuError },
      );
    }
  }

  private tryDetect(): void {
    const video = this.video;
    const landmarker = this.landmarker;
    const callbacks = this.callbacks;

    if (
      !this.running ||
      !video ||
      !landmarker ||
      !callbacks ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth === 0
    ) {
      return;
    }

    const now = performance.now();
    const interval = 1000 / HAND_CONFIG.targetDetectionFps;

    if (now - this.lastDetectAt < interval) {
      return;
    }

    if (video.currentTime === this.lastVideoTime) {
      return;
    }

    this.lastDetectAt = now;
    this.lastVideoTime = video.currentTime;

    const timestamp = Math.max(now, this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;

    try {
      const result = landmarker.detectForVideo(video, timestamp);
      this.consecutiveFailures = 0;
      callbacks.onHands(this.toTrackedHands(result, timestamp), now);
    } catch (error) {
      this.consecutiveFailures += 1;

      if (this.consecutiveFailures >= 3) {
        this.stop();
        callbacks.onError(
          new HandTrackerError('手部识别中断，请重试。', { cause: error }),
        );
      }
    }
  }

  private toTrackedHands(
    result: HandLandmarkerResult,
    timestampMs: number,
  ): TrackedHand[] {
    const hands: TrackedHand[] = [];
    const timeSeconds = timestampMs / 1000;

    for (let slot = 0; slot < result.landmarks.length; slot += 1) {
      const landmarks = result.landmarks[slot];

      if (!landmarks || landmarks.length < HAND_LANDMARK_COUNT) {
        continue;
      }

      const category = result.handedness[slot]?.[0];
      const handedness = normalizeHandedness(category?.categoryName);
      const score = category?.score ?? 0;
      const existing = this.filters.get(slot);

      const shouldReset =
        !existing ||
        existing.handedness !== handedness ||
        timestampMs - existing.lastSeenMs > HAND_CONFIG.resetFilterAfterMs;

      const smoother = shouldReset
        ? new LandmarkSmoother(HAND_CONFIG.oneEuro, HAND_LANDMARK_COUNT)
        : existing.smoother;

      const smoothed = smoother.filter(landmarks, timeSeconds);

      this.filters.set(slot, {
        handedness,
        lastSeenMs: timestampMs,
        smoother,
      });

      hands.push({
        slot,
        handedness,
        score,
        landmarks: smoothed,
      });
    }

    return hands;
  }
}

function normalizeHandedness(value: string | undefined): Handedness {
  if (value === 'Left' || value === 'Right') {
    return value;
  }

  return 'Unknown';
}
