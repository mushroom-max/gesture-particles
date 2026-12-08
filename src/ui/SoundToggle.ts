interface SoundToggleOptions {
  muted: boolean;
  onToggle: (muted: boolean) => void;
}

/**
 * 顶栏里唯一一个“声音”开关。
 * 默认不打扰；用户打开后才会有 drone 与落印提示音。
 */
export class SoundToggle {
  private readonly button: HTMLButtonElement;
  private readonly onToggle: (muted: boolean) => void;
  private muted: boolean;

  constructor(host: HTMLElement, options: SoundToggleOptions) {
    this.onToggle = options.onToggle;
    this.muted = options.muted;

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'sound-toggle';
    this.button.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path class="sound-toggle__cone" d="M4 9v6h4l5 4V5L8 9H4z" />
        <path class="sound-toggle__wave sound-toggle__wave--near" d="M16.5 8.5a5 5 0 0 1 0 7" />
        <path class="sound-toggle__wave" d="M19 6a8.5 8.5 0 0 1 0 12" />
        <path class="sound-toggle__slash" d="M4 20 20 4" />
      </svg>
    `;

    this.button.addEventListener('click', (event) => {
      event.stopPropagation();
      this.setMuted(!this.muted);
      this.onToggle(this.muted);
    });

    this.button.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    host.append(this.button);
    this.apply();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.apply();
  }

  dispose(): void {
    this.button.remove();
  }

  private apply(): void {
    this.button.classList.toggle('is-muted', this.muted);
    this.button.setAttribute('aria-pressed', String(!this.muted));
    this.button.setAttribute(
      'aria-label',
      this.muted ? '开启声音' : '关闭声音',
    );
    this.button.title = this.muted ? '开启声音' : '关闭声音';
  }
}
