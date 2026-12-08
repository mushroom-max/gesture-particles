import type { ThemeId } from '../config';

interface ChapterMeta {
  index: string;
  title: string;
  en: string;
  line: string;
  stage: string;
  seal: string;
  combo: string;
}

const CHAPTERS: Record<ThemeId, ChapterMeta> = {
  swords: {
    index: '第 一 幕',
    title: '万剑归宗',
    en: 'SWORDS',
    line: '一剑破空，万剑归宗',
    stage: '剑 成',
    seal: '剑',
    combo: '定式 · 握拳 → 双掌前推 → 张开',
  },
  revival: {
    index: '第 二 幕',
    title: '万物复苏',
    en: 'REVIVAL',
    line: '一院春深，花开见性',
    stage: '花 开',
    seal: '花',
    combo: '定式 · 张开 → 双手拉开 → 握拳',
  },
  interstellar: {
    index: '第 三 幕',
    title: '星际穿越',
    en: 'INTERSTELLAR',
    line: '一瞬万里，星河可渡',
    stage: '星 聚',
    seal: '星',
    combo: '定式 · 双掌前推 → 双手拉开 → 挥手',
  },
};

const CHAPTER_VISIBLE_MS = 2800;
const STAGE_DELAY_MS = 1250;

/**
 * 幕卡是画面的一部分，而不是 toast：
 * 进入一幕时压住转场，标题、英文、编号和一句题记同屏；
 * 成器完成后再补一个“剑成 / 花开 / 星聚”的小字。
 */
export class ChapterCard {
  private readonly root: HTMLElement;
  private readonly indexEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly enEl: HTMLElement;
  private readonly lineEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly comboEl: HTMLElement;
  private readonly sealEl: HTMLElement;
  private readonly sealMarkEl: HTMLElement;
  private readonly sealTitleEl: HTMLElement;
  private readonly sealLineEl: HTMLElement;
  private hideTimer: number | null = null;
  private stageTimer: number | null = null;
  private hideDelay = CHAPTER_VISIBLE_MS;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'chapter-card';
    this.root.hidden = true;
    this.root.setAttribute('aria-live', 'polite');
    this.root.setAttribute('aria-atomic', 'true');
    this.root.innerHTML = `
      <div class="chapter-card__inner">
        <p class="chapter-card__index"></p>
        <div class="chapter-card__rule" aria-hidden="true"></div>
        <h2 class="chapter-card__title"></h2>
        <p class="chapter-card__en"></p>
        <p class="chapter-card__line"></p>
        <p class="chapter-card__stage"></p>
        <p class="chapter-card__combo"></p>
      </div>
      <div class="chapter-card__seal" hidden>
        <span class="chapter-card__seal-mark"></span>
        <span class="chapter-card__seal-title"></span>
        <span class="chapter-card__seal-line"></span>
      </div>
    `;

    this.indexEl = requireElement(this.root, '.chapter-card__index');
    this.titleEl = requireElement(this.root, '.chapter-card__title');
    this.enEl = requireElement(this.root, '.chapter-card__en');
    this.lineEl = requireElement(this.root, '.chapter-card__line');
    this.stageEl = requireElement(this.root, '.chapter-card__stage');
    this.comboEl = requireElement(this.root, '.chapter-card__combo');
    this.sealEl = requireElement(this.root, '.chapter-card__seal');
    this.sealMarkEl = requireElement(this.root, '.chapter-card__seal-mark');
    this.sealTitleEl = requireElement(this.root, '.chapter-card__seal-title');
    this.sealLineEl = requireElement(this.root, '.chapter-card__seal-line');

    host.append(this.root);
  }

  get isVisible(): boolean {
    return !this.root.hidden;
  }

  show(theme: ThemeId): void {
    const meta = CHAPTERS[theme];

    this.clearTimers();
    this.hideDelay = CHAPTER_VISIBLE_MS;
    this.root.dataset.mode = 'chapter';
    this.root.classList.remove('is-visible');
    this.root.hidden = false;
    this.root.setAttribute('aria-label', `${meta.index} ${meta.title}`);

    this.indexEl.textContent = meta.index;
    this.titleEl.textContent = meta.title;
    this.enEl.textContent = meta.en;
    this.lineEl.textContent = meta.line;
    this.stageEl.textContent = meta.stage;
    this.stageEl.classList.remove('is-visible');
    this.comboEl.textContent = meta.combo;
    this.comboEl.classList.remove('is-visible');
    this.sealEl.hidden = true;
    this.sealEl.classList.remove('is-visible');

    // 先让 hidden 生效，再加 class，CSS 的淡入才会真正播放。
    window.requestAnimationFrame(() => {
      this.root.classList.add('is-visible');
    });

    this.stageTimer = window.setTimeout(() => {
      this.stageEl.classList.add('is-visible');
      this.comboEl.classList.add('is-visible');
    }, STAGE_DELAY_MS);

    this.scheduleHide();
  }

  /** 朱印落下：同一张卡收束成一枚印，给完成一个明确的视觉句号。 */
  showSeal(theme: ThemeId): void {
    const meta = CHAPTERS[theme];

    this.clearTimers();
    this.hideDelay = 2200;
    this.root.dataset.mode = 'seal';
    this.root.classList.remove('is-visible');
    this.root.hidden = false;
    this.root.setAttribute('aria-label', `朱印 ${meta.seal}，${meta.title}已成`);

    this.sealMarkEl.textContent = meta.seal;
    this.sealTitleEl.textContent = `朱印 · ${meta.seal}`;
    this.sealLineEl.textContent = `${meta.title} · 已成`;

    this.sealEl.hidden = false;
    this.sealEl.classList.remove('is-visible');

    window.requestAnimationFrame(() => {
      this.root.classList.add('is-visible');
      this.sealEl.classList.add('is-visible');
    });

    this.scheduleHide();
  }

  showComplete(): void {
    this.clearTimers();
    this.hideDelay = 3400;
    this.root.dataset.mode = 'seal';
    this.root.classList.remove('is-visible');
    this.root.hidden = false;
    this.root.setAttribute('aria-label', '三枚朱印已归卷，手卷已成');

    this.sealMarkEl.textContent = '卷';
    this.sealTitleEl.textContent = '手 卷 已 成';
    this.sealLineEl.textContent = '三枚朱印，已归卷中';

    this.sealEl.hidden = false;
    this.sealEl.classList.remove('is-visible');

    window.requestAnimationFrame(() => {
      this.root.classList.add('is-visible');
      this.sealEl.classList.add('is-visible');
    });

    this.scheduleHide();
  }

  hide(): void {
    this.clearTimers();
    this.root.classList.remove('is-visible');

    const timer = window.setTimeout(() => {
      this.root.hidden = true;
    }, 380);

    this.hideTimer = timer;
  }

  private scheduleHide(): void {
    this.hideTimer = window.setTimeout(() => {
      this.root.classList.remove('is-visible');
      window.setTimeout(() => {
        this.root.hidden = true;
      }, 420);
    }, this.hideDelay);
  }

  private clearTimers(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    if (this.stageTimer !== null) {
      window.clearTimeout(this.stageTimer);
      this.stageTimer = null;
    }
  }
}

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}
