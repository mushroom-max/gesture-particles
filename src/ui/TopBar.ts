import {
  QUALITY_OPTIONS,
  SCENE_MODES,
  THEME_OPTIONS,
  isQualityId,
  isSceneModeId,
  isThemeId,
  type QualityId,
  type SceneModeId,
  type ThemeId,
} from '../config';

interface TopBarOptions {
  mode: SceneModeId;
  theme: ThemeId;
  quality: QualityId;
  onModeChange?: (mode: SceneModeId) => void;
  onThemeChange?: (theme: ThemeId) => void;
  onQualityChange?: (quality: QualityId) => void;
}

const QUALITY_SHORT: Record<QualityId, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

/**
 * 顶部只保留三组真正的选择：场景、主题、画质。
 * 画质压成一个循环按钮，把原来的 3 个点击目标减到 1 个。
 */
export class TopBar {
  private readonly root: HTMLElement;
  private readonly options: TopBarOptions;
  private readonly modeHost: HTMLElement;
  private readonly themeHost: HTMLElement;
  private readonly qualityHost: HTMLElement;
  private readonly modeButtons = new Map<SceneModeId, HTMLButtonElement>();
  private readonly themeButtons = new Map<ThemeId, HTMLButtonElement>();
  private qualityButton!: HTMLButtonElement;

  private mode: SceneModeId;
  private theme: ThemeId;
  private quality: QualityId;

  constructor(root: HTMLElement, options: TopBarOptions) {
    this.root = root;
    this.options = options;
    this.mode = options.mode;
    this.theme = options.theme;
    this.quality = options.quality;

    this.modeHost = requireElement(root, '[data-mode-tabs]');
    this.themeHost = requireElement(root, '[data-theme-picker]');
    this.qualityHost = requireElement(root, '[data-quality-picker]');

    this.buildModes();
    this.buildThemes();
    this.buildQuality();
    this.syncState();

    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('pointermove', (event) => event.stopPropagation());
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  setMode(mode: SceneModeId): void {
    if (this.mode === mode) {
      return;
    }

    this.mode = mode;
    this.syncState();
  }

  setTheme(theme: ThemeId): void {
    if (this.theme === theme) {
      return;
    }

    this.theme = theme;
    this.syncState();
  }

  setQuality(quality: QualityId): void {
    if (this.quality === quality) {
      return;
    }

    this.quality = quality;
    this.syncState();
  }

  private buildModes(): void {
    this.modeHost.replaceChildren();

    for (const mode of SCENE_MODES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'top-option';
      button.dataset.mode = mode.id;
      button.textContent = mode.label;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        if (this.mode === mode.id) {
          return;
        }

        this.mode = mode.id;
        this.syncState();
        this.options.onModeChange?.(mode.id);
      });
      this.modeHost.append(button);
      this.modeButtons.set(mode.id, button);
    }
  }

  private buildThemes(): void {
    this.themeHost.replaceChildren();

    for (const theme of THEME_OPTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'top-option top-option--theme';
      button.dataset.theme = theme.id;
      button.textContent = theme.label;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        if (this.theme === theme.id) {
          return;
        }

        this.theme = theme.id;
        this.syncState();
        this.options.onThemeChange?.(theme.id);
      });
      this.themeHost.append(button);
      this.themeButtons.set(theme.id, button);
    }
  }

  private buildQuality(): void {
    this.qualityHost.replaceChildren();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'top-option top-option--quality';
    button.dataset.qualityCycle = 'true';
    button.setAttribute('aria-label', '切换画质');
    button.addEventListener('click', () => {
      const current = QUALITY_OPTIONS.findIndex((item) => item.id === this.quality);
      const next = QUALITY_OPTIONS[(current + 1) % QUALITY_OPTIONS.length];

      this.quality = next.id;
      this.syncState();
      this.options.onQualityChange?.(next.id);
    });
    this.qualityHost.append(button);
    this.qualityButton = button;
  }

  private syncState(): void {
    this.root.dataset.mode = this.mode;
    this.root.dataset.theme = this.theme;
    this.root.dataset.quality = this.quality;

    for (const [id, button] of this.modeButtons) {
      const active = id === this.mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }

    for (const [id, button] of this.themeButtons) {
      const active = id === this.theme;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }

    this.qualityButton.textContent = `画质 · ${QUALITY_SHORT[this.quality]}`;
    this.qualityButton.classList.add('is-active');
  }
}

function requireElement<T extends Element>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}

export function isModeId(value: string): value is SceneModeId {
  return isSceneModeId(value);
}

export function isThemeOption(value: string): value is ThemeId {
  return isThemeId(value);
}

export function isQualityOption(value: string): value is QualityId {
  return isQualityId(value);
}
