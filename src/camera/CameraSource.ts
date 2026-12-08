import { APP_CONFIG } from '../config';

export type CameraErrorCode =
  | 'permission'
  | 'not-found'
  | 'busy'
  | 'unsupported'
  | 'security'
  | 'unknown';

export class CameraSourceError extends Error {
  constructor(
    readonly code: CameraErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'CameraSourceError';
  }
}

/**
 * 只负责摄像头流与 video 元素之间的连接，不负责展示样式或识别。
 */
export class CameraSource {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;

  async start(video: HTMLVideoElement): Promise<void> {
    this.stop();

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new CameraSourceError(
        'unsupported',
        '当前浏览器或页面环境不支持摄像头。摄像头需要 HTTPS 或本机开发服务器。',
      );
    }

    this.video = video;

    let stream: MediaStream;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: APP_CONFIG.camera.facingMode,
          width: APP_CONFIG.camera.width,
          height: APP_CONFIG.camera.height,
          frameRate: APP_CONFIG.camera.frameRate,
        },
      });
    } catch (error) {
      this.video = null;
      throw mapCameraError(error);
    }

    this.stream = stream;
    video.srcObject = stream;

    try {
      await waitForVideoMetadata(video);
      await video.play();
    } catch (error) {
      this.stop();
      throw new CameraSourceError(
        'unknown',
        '摄像头已授权，但画面启动失败。请重试。',
        { cause: error },
      );
    }

    if (video.videoWidth === 0 || video.videoHeight === 0) {
      this.stop();
      throw new CameraSourceError('unknown', '摄像头没有输出有效画面。请重试。');
    }
  }

  stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }

    this.video = null;
  }
}

function waitForVideoMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for camera metadata.'));
    }, 15000);

    const onLoaded = (): void => {
      cleanup();
      resolve();
    };

    const onError = (): void => {
      cleanup();
      reject(new Error('Camera video element failed.'));
    };

    const cleanup = (): void => {
      window.clearTimeout(timeout);
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

function mapCameraError(error: unknown): CameraSourceError {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String(error.name)
      : '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return new CameraSourceError(
        'permission',
        '摄像头权限被拒绝。请在浏览器地址栏允许摄像头访问后重试。',
        { cause: error },
      );
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return new CameraSourceError(
        'not-found',
        '没有找到可用摄像头。你可以使用指针模式继续。',
        { cause: error },
      );
    case 'NotReadableError':
    case 'TrackStartError':
      return new CameraSourceError(
        'busy',
        '摄像头被其他应用占用，或系统不允许访问。',
        { cause: error },
      );
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return new CameraSourceError(
        'unknown',
        '当前摄像头不支持所需参数，请重试。',
        { cause: error },
      );
    case 'SecurityError':
      return new CameraSourceError(
        'security',
        '摄像头被浏览器安全策略阻止。请使用 HTTPS 页面打开。',
        { cause: error },
      );
    case 'NotSupportedError':
      return new CameraSourceError(
        'unsupported',
        '当前浏览器不支持摄像头访问。',
        { cause: error },
      );
    default:
      return new CameraSourceError(
        'unknown',
        '摄像头启动失败，请重试或使用指针模式。',
        { cause: error },
      );
  }
}
