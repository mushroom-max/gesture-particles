import {
  THEME_OPTIONS,
  isThemeId,
  type ThemeId,
} from '../config';

export const SEALS_STORAGE_KEY = 'gesture-particles:seals:v1';

const SEAL_MARKS: Record<ThemeId, string> = {
  swords: '剑',
  revival: '花',
  interstellar: '星',
};

const SEALED_CLASS = 'is-sealed';
const COMPLETE_CLASS = 'is-complete';

/**
 * 朱印是这卷手卷的“进度”，不是关卡分数：
 * 同一枚印只落一次，三枚齐了就是手卷完成。
 */
export class SealRow {
  private readonly root: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly items = new Map<ThemeId, HTMLElement>();
  private readonly sealed = new Set<ThemeId>();

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'seal-row';
    this.root.setAttribute('role', 'list');
    this.root.setAttribute('aria-label', '朱印收集');
    this.root.innerHTML = `
      <span class="seal-row__label">朱 印</span>
      <div class="seal-row__list"></div>
      <span class="seal-row__status" aria-live="polite"></span>
    `;

    this.statusEl = requireElement(this.root, '.seal-row__status');
    const list = requireElement(this.root, '.seal-row__list');

    for (const option of THEME_OPTIONS) {
      const item = document.createElement('span');
      item.className = 'seal';
      item.setAttribute('role', 'listitem');
      item.dataset.seal = option.id;
      item.innerHTML = `
        <span class="seal__mark">${SEAL_MARKS[option.id]}</span>
        <span class="seal__label">${option.label}</span>
      `;
      list.append(item);
      this.items.set(option.id, item);
    }

    host.append(this.root);
    this.read();
    this.render(false);
  }

  get isComplete(): boolean {
    return this.sealed.size === THEME_OPTIONS.length;
  }

  get sealedThemes(): ThemeId[] {
    return [...this.sealed];
  }

  has(theme: ThemeId): boolean {
    return this.sealed.has(theme);
  }

  /** 返回 true 表示这是一枚新印；重复完成不会重复落印。 */
  seal(theme: ThemeId): boolean {
    if (this.sealed.has(theme)) {
      return false;
    }

    this.sealed.add(theme);
    this.write();
    this.render(true);
    return true;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  reset(): void {
    this.sealed.clear();
    this.write();
    this.render(false);
  }

  dispose(): void {
    this.root.remove();
  }

  private read(): void {
    try {
      const raw = window.localStorage.getItem(SEALS_STORAGE_KEY);

      if (!raw) {
        return;
      }

      const parsed: unknown = JSON.parse(raw);

      if (!Array.isArray(parsed)) {
        return;
      }

      for (const value of parsed) {
        if (typeof value === 'string' && isThemeId(value)) {
          this.sealed.add(value);
        }
      }
    } catch {
      // 隐私模式或损坏的存储都不该挡住开场。
    }
  }

  private write(): void {
    try {
      window.localStorage.setItem(
        SEALS_STORAGE_KEY,
        JSON.stringify(this.sealedThemes),
      );
    } catch {
      // 存不下就只在这一次会话里生效。
    }
  }

  private render(animate: boolean): void {
    for (const option of THEME_OPTIONS) {
      const item = this.items.get(option.id);

      if (!item) {
        continue;
      }

      const isSealed = this.sealed.has(option.id);
      item.classList.toggle(SEALED_CLASS, isSealed);
      item.classList.toggle('is-new', animate && isSealed);
      item.setAttribute(
        'aria-label',
        `${option.label}，${isSealed ? '已得朱印' : '未得朱印'}`,
      );
    }

    const complete = this.isComplete;
    this.root.classList.toggle(COMPLETE_CLASS, complete);
    this.statusEl.textContent = complete
      ? '三印已成'
      : `${this.sealed.size} / ${THEME_OPTIONS.length}`;
  }
}

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}
