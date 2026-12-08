import type { Vec2 } from './handTypes';

/**
 * 唯一的坐标映射入口。
 *
 * 视频以 object-fit: cover + CSS scaleX(-1) 显示。
 * MediaPipe 输出的是未镜像视频归一化坐标，所以这里：
 *   1. 只翻转一次 x；
 *   2. 按 cover 的缩放与居中裁切换算到显示空间 0..1。
 *
 * 后续所有特效都使用 mapVideoPoint 的输出，主题不得再自行翻转。
 */
export class ViewportMapper {
  private viewportWidth = 1;
  private viewportHeight = 1;
  private videoWidth = 1;
  private videoHeight = 1;

  setViewport(width: number, height: number): void {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
  }

  setVideo(width: number, height: number): void {
    this.videoWidth = Math.max(width, 1);
    this.videoHeight = Math.max(height, 1);
  }

  get viewportAspect(): number {
    return this.viewportWidth / this.viewportHeight;
  }

  get videoAspect(): number {
    return this.videoWidth / this.videoHeight;
  }

  /** 视频归一化坐标 → 屏幕像素坐标（只在这里翻转一次 x）。 */
  mapVideoPointToPixels(point: Vec2): Vec2 {
    const scale = Math.max(
      this.viewportWidth / this.videoWidth,
      this.viewportHeight / this.videoHeight,
    );
    const displayedWidth = this.videoWidth * scale;
    const displayedHeight = this.videoHeight * scale;
    const offsetX = (this.viewportWidth - displayedWidth) / 2;
    const offsetY = (this.viewportHeight - displayedHeight) / 2;

    // 这是整个项目唯一的一次 x 翻转。
    const mirroredX = 1 - point.x;

    return {
      x: offsetX + mirroredX * displayedWidth,
      y: offsetY + point.y * displayedHeight,
    };
  }

  /** 视频归一化坐标 → 屏幕归一化坐标。 */
  mapVideoPoint(point: Vec2): Vec2 {
    const pixel = this.mapVideoPointToPixels(point);

    return {
      x: pixel.x / this.viewportWidth,
      y: pixel.y / this.viewportHeight,
    };
  }

  /** 显示空间 0..1 → NDC，方便后续渲染层直接使用。 */
  toNdc(point: Vec2): Vec2 {
    return {
      x: point.x * 2 - 1,
      y: 1 - point.y * 2,
    };
  }
}
