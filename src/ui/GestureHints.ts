import {
  GESTURE_HINTS_STORAGE_KEY,
  THEME_GUIDES,
  getFingerActionLabel,
  type GuideGestureId,
  type ThemeId,
} from '../config';
import type { GestureStateId } from '../config';
import { GUIDE_ICONS } from './hintIcons';

type ToastTimer = number | null;

const PRIMARY_GESTURES = new Set<GuideGestureId>(['fist', 'open', 'push']);

/**
 * 显眼的操作指南 + 可完全卸载的提示层。
 *
 * 指南是 DOM 文本/图标，不含 canvas，不拦截指针事件；
 * 只显示当前主题相关的手势，避免一上来给用户六个无关按钮。
 */
export class GestureHints {
  private readonly toggle: HTMLButtonElement;
  private enabled: boolean;
  private chromeVisible = false;
  private handPresent = false;
  private pointerMode = false;
  private layer: HTMLElement | null = null;
  private items = new Map<GuideGestureId, HTMLElement>();
  private titleElement: HTMLElement | null = null;
  private subtitleElement: HTMLElement | null = null;
  private activeLabelElement: HTMLElement | null = null;
  private toastElement: HTMLElement | null = null;
  private toastTimer: ToastTimer = null;
  private introShown = false;
  private expanded = false;

  private theme: ThemeId = 'swords';
  private activeState: GestureStateId = 'idle';
  private activePush = false;
  private activeFingerCount = 0;
  private fingerLabel: string | null = null;
  private enterFrameA: number | null = null;
  private enterFrameB: number | null = null;

  constructor(
    toggleHost: HTMLElement,
    private readonly layerHost: HTMLElement,
    initialTheme: ThemeId,
  ) {
    this.theme = initialTheme;
    const stored = readStoredEnabled();
    this.enabled = stored ?? true;

    if (stored === null) {
      writeEnabled(this.enabled);
    }

    this.toggle = createToggle();
    toggleHost.replaceChildren(this.toggle);
    this.toggle.addEventListener('click', () => {
      this.setEnabled(!this.enabled);
    });
    this.syncToggle();
  }

  setTheme(theme: ThemeId): void {
    if (this.theme === theme && this.layer) {
      return;
    }

    this.theme = theme;
    this.activeState = 'idle';
    this.activePush = false;
    this.activeFingerCount = 0;
    this.fingerLabel = null;

    if (this.layer) {
      this.renderGuideContent();
    }
  }

  setVisible(visible: boolean): void {
    this.chromeVisible = visible;
    this.syncLayer();
  }

  setPointerMode(enabled: boolean): void {
    if (this.pointerMode === enabled) {
      return;
    }

    this.pointerMode = enabled;
    this.updateActiveLabel();
  }

  setHandPresent(present: boolean): void {
    if (this.handPresent === present) {
      return;
    }

    this.handPresent = present;
    this.layer?.classList.toggle('is-receded', present);
  }

  /**
   * 每帧调用。只在状态真正变化时写 DOM，避免布局抖动。
   */
  setActive(
    state: GestureStateId,
    push: number,
    fingerCount: number,
  ): void {
    const pushActive = push >= 0.24;

    if (state !== this.activeState) {
      this.activeState = state;
      this.syncActiveClasses();
      this.updateActiveLabel();
    }

    if (pushActive !== this.activePush) {
      this.activePush = pushActive;
      this.syncActiveClasses();
      this.updateActiveLabel();
    }

    if (fingerCount !== this.activeFingerCount) {
      this.activeFingerCount = fingerCount;
      this.fingerLabel = getFingerActionLabel(this.theme, fingerCount);
      this.syncActiveClasses();
      this.updateActiveLabel();
      this.updateFingerDetail();
    }
  }

  showFingerCount(theme: ThemeId, count: number): void {
    if (theme !== this.theme) {
      this.theme = theme;
    }

    const label = getFingerActionLabel(theme, count);

    if (label) {
      this.showToast(`${count} 指 · ${label}`);
    }
  }

  showIntro(): void {
    // 手机竖屏直接看底部手势条，顶部浮层会压住章节卡。
    if (window.matchMedia('(max-width: 759px)').matches) {
      return;
    }

    if (this.introShown || !this.enabled) {
      return;
    }

    this.introShown = true;
    this.showToast('握拳 · 张手 · 双掌前推　右上角 ? 查看全部手势', 4.4);
  }

  showToast(message: string, durationSeconds = 1.8): void {
    if (!this.enabled || !this.chromeVisible) {
      return;
    }

    this.syncLayer();

    if (!this.toastElement) {
      return;
    }

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }

    this.toastElement.textContent = message;
    this.toastElement.classList.remove('is-show');
    // 强制回流以重启动画。
    void this.toastElement.offsetWidth;
    this.toastElement.classList.add('is-show');
    this.toastTimer = window.setTimeout(() => {
      this.toastTimer = null;
      this.toastElement?.classList.remove('is-show');
    }, durationSeconds * 1000);
  }

  private setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }

    this.enabled = enabled;
    writeEnabled(enabled);
    this.syncToggle();
    this.syncLayer();
  }

  private syncToggle(): void {
    this.toggle.setAttribute('aria-checked', String(this.enabled));
    this.toggle.classList.toggle('is-on', this.enabled);
  }

  private syncLayer(): void {
    if (this.chromeVisible && this.enabled) {
      if (!this.layer) {
        this.mountLayer();
      }
      return;
    }

    this.unmountLayer();
  }

  private mountLayer(): void {
    const layer = document.createElement('aside');
    layer.className = 'gesture-guide';
    layer.setAttribute('aria-label', '手势操作指南');
    layer.innerHTML = `
      <div class="gesture-guide__panel">
        <div class="gesture-guide__head">
          <div class="gesture-guide__title" data-guide-title></div>
          <div class="gesture-guide__subtitle" data-guide-subtitle></div>
        </div>
        <div class="gesture-guide__grid" data-guide-grid></div>
        <button class="gesture-guide__expand" data-guide-expand type="button" aria-expanded="false">全部手势</button>
        <div class="gesture-guide__active" data-guide-active></div>
      </div>
      <div class="gesture-guide__toast" role="status" aria-live="polite"></div>
    `;

    this.layerHost.append(layer);
    this.layer = layer;
    this.titleElement = layer.querySelector('[data-guide-title]');
    this.subtitleElement = layer.querySelector('[data-guide-subtitle]');
    this.activeLabelElement = layer.querySelector('[data-guide-active]');
    this.toastElement = layer.querySelector('[data-guide-toast]');
    this.renderGuideContent();
    layer.classList.toggle('is-receded', this.handPresent);

    layer.addEventListener('click', (event) => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      if (target.closest('[data-guide-expand]')) {
        this.expanded = !this.expanded;
        this.renderGuideContent();
      }
    });

    // 先以 opacity: 0 挂载，再进入可见状态，让指南有一次柔和的首次淡入。
    this.enterFrameA = requestAnimationFrame(() => {
      this.enterFrameA = null;
      this.enterFrameB = requestAnimationFrame(() => {
        this.enterFrameB = null;

        if (this.layer === layer) {
          layer.classList.add('is-visible');
        }
      });
    });
  }

  private renderGuideContent(): void {
    if (!this.layer) {
      return;
    }

    const guide = THEME_GUIDES[this.theme];
    this.items.clear();

    if (this.titleElement) {
      this.titleElement.textContent = guide.title;
    }

    if (this.subtitleElement) {
      this.subtitleElement.textContent = guide.subtitle;
    }

    const existingGrid = this.layer.querySelector('[data-guide-grid]');

    if (!existingGrid) {
      return;
    }

    existingGrid.innerHTML = (this.expanded
      ? guide.items
      : guide.items.filter((item) => PRIMARY_GESTURES.has(item.id))
    )
      .map(
        (item) => `
          <div class="gesture-guide__item" data-gesture="${item.id}">
            <span class="gesture-guide__icon">${GUIDE_ICONS[item.id]}</span>
            <span class="gesture-guide__copy">
              <strong>${item.label}</strong>
              <em>${item.detail}</em>
            </span>
          </div>
        `,
      )
      .join('');

    for (const element of existingGrid.querySelectorAll<HTMLElement>(
      '[data-gesture]',
    )) {
      const id = element.dataset.gesture as GuideGestureId | undefined;

      if (id) {
        this.items.set(id, element);
      }
    }

    this.updateFingerDetail();
    this.syncActiveClasses();
    this.updateActiveLabel();

    const expand = this.layer.querySelector<HTMLElement>('[data-guide-expand]');

    if (expand) {
      expand.textContent = this.expanded ? '收起手势' : '全部手势';
      expand.setAttribute('aria-expanded', String(this.expanded));
    }
  }

  private syncActiveClasses(): void {
    const active = new Set<GuideGestureId>();

    if (this.activeState === 'gather') {
      active.add('fist');
    } else if (this.activeState === 'release') {
      active.add('open');
    } else if (this.activeState === 'spread') {
      active.add('spread');
    } else if (this.activeState === 'swipe') {
      active.add('swipe');
    }

    if (this.activePush) {
      active.add('push');
    }

    if (this.activeFingerCount >= 1 && this.activeFingerCount <= 5) {
      active.add('fingers');
    }

    for (const [id, element] of this.items) {
      element.classList.toggle('is-active', active.has(id));
    }
  }

  private updateFingerDetail(): void {
    const item = this.items.get('fingers');

    if (!item) {
      return;
    }

    const detail = item.querySelector('em');
    const defaultDetail = THEME_GUIDES[this.theme].items.find(
      (entry) => entry.id === 'fingers',
    )?.detail;

    if (detail) {
      detail.textContent = this.fingerLabel ?? defaultDetail ?? '';
    }
  }

  private updateActiveLabel(): void {
    if (!this.activeLabelElement) {
      return;
    }

    const parts: string[] = [];

    if (this.activePush) {
      parts.push(this.theme === 'swords' ? '双掌前推 · 巨剑' : '双掌前推 · 放大');
    } else if (this.activeState === 'gather') {
      parts.push(this.theme === 'revival' ? '握拳 · 含苞' : '握拳 · 收拢');
    } else if (this.activeState === 'release') {
      parts.push(this.theme === 'revival' ? '张开 · 盛放' : '张开 · 释放');
    } else if (this.activeState === 'spread') {
      parts.push('双手拉开 · 扩张');
    } else if (this.activeState === 'swipe') {
      parts.push('挥手 · 拖尾');
    }

    if (this.fingerLabel) {
      parts.push(`${this.activeFingerCount} 指 · ${this.fingerLabel}`);
    }

    this.activeLabelElement.textContent =
      parts.length > 0
        ? parts.join('　')
        : this.pointerMode
          ? '拖动指针 · 按住聚拢 · 滚动前推 · 停住观微'
          : '等待手势 · 手放入画面';
  }

  private unmountLayer(): void {
    if (this.enterFrameA !== null) {
      cancelAnimationFrame(this.enterFrameA);
      this.enterFrameA = null;
    }

    if (this.enterFrameB !== null) {
      cancelAnimationFrame(this.enterFrameB);
      this.enterFrameB = null;
    }

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    this.layer?.remove();
    this.layer = null;
    this.items.clear();
    this.titleElement = null;
    this.subtitleElement = null;
    this.activeLabelElement = null;
    this.toastElement = null;
  }
}

function createToggle(): HTMLButtonElement {
  const button = document.createElement('button');

  button.type = 'button';
  button.className = 'hint-toggle';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-label', '操作提示');
  button.innerHTML =
    '<span class="hint-toggle__icon" aria-hidden="true">?</span>' +
    '<span class="hint-toggle__label">操作提示</span>';

  return button;
}

function readStoredEnabled(): boolean | null {
  try {
    const value = window.localStorage.getItem(GESTURE_HINTS_STORAGE_KEY);

    if (value === '1') {
      return true;
    }

    if (value === '0') {
      return false;
    }

    return null;
  } catch {
    return null;
  }
}

function writeEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(
      GESTURE_HINTS_STORAGE_KEY,
      enabled ? '1' : '0',
    );
  } catch {
    // 隐私模式或存储被禁用时，仅本次会话生效。
  }
}
