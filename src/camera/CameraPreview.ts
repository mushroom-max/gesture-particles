/**
 * 摄像头画面只在这里展示。
 * CSS 的 scaleX(-1) 是显示镜像；坐标翻转只在 ViewportMapper 里做一次。
 */
export class CameraPreview {
  readonly video: HTMLVideoElement;

  constructor(host: HTMLElement) {
    const video = document.createElement('video');

    video.className = 'camera-video';
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('muted', '');
    video.setAttribute('aria-hidden', 'true');

    host.replaceChildren(video);
    this.video = video;
  }

  setVisible(visible: boolean): void {
    this.video.classList.toggle('is-visible', visible);
  }

  reset(): void {
    this.video.pause();
    this.video.srcObject = null;
    this.setVisible(false);
  }
}
