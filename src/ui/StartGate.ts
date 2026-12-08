import { THEME_OPTIONS, type SceneModeId, type ThemeId } from '../config';
import { SealRow } from './SealRow';

interface StartGateHandlers {
  onStart: (mode: SceneModeId) => void;
  onPointer: () => void;
  onPreviewTheme?: (theme: ThemeId) => void;
}

interface ActMeta {
  kicker: string;
  hint: string;
}

const ACT_META: Record<ThemeId, ActMeta> = {
  swords: {
    kicker: '剑鸣 · 一刃破空',
    hint: '握拳收剑，张手万剑齐发',
  },
  revival: {
    kicker: '花信 · 一院春深',
    hint: '手指数决定花种，张手让花海盛放',
  },
  interstellar: {
    kicker: '星河 · 一瞬万里',
    hint: '双掌前推进入星系，手指聚焦行星',
  },
};

const DEFAULT_COPY =
  '三种东方意象，用一双手调度：收拢、绽放、穿过星河。摄像头画面只在本地推理，不会离开这台设备。';

/**
 * 首屏是“序幕”，不是“登录页”：
 * 左边是标题和入口，右边留白给正在自动演示的粒子。
 */
export class StartGate {
  private readonly gate: HTMLElement;
  private readonly inner: HTMLElement;
  private readonly eyebrow: HTMLElement;
  private readonly title: HTMLElement;
  private readonly copy: HTMLElement;
  private readonly status: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly errorActions: HTMLElement;
  private readonly privacy: HTMLElement;
  private readonly actHost: HTMLElement;
  private readonly seals: SealRow;
  private readonly handlers: StartGateHandlers;
  private readonly actButtons = new Map<ThemeId, HTMLButtonElement>();
  private activeTheme: ThemeId = THEME_OPTIONS[0].id;
  private hideTimer: number | null = null;

  constructor(gate: HTMLElement, handlers: StartGateHandlers) {
    this.gate = gate;
    this.handlers = handlers;
    this.inner = requireElement(gate, '.gate__inner');
    this.eyebrow = requireElement(gate, '[data-gate-eyebrow]');
    this.title = requireElement(gate, '[data-gate-title]');
    this.copy = requireElement(gate, '[data-gate-copy]');
    this.status = requireElement(gate, '[data-gate-status]');
    this.actions = requireElement(gate, '[data-actions-start]');
    this.errorActions = requireElement(gate, '[data-actions-error]');
    this.privacy = requireElement(gate, '[data-gate-privacy]');
    this.actHost = requireElement(gate, '[data-gate-acts]');
    this.seals = new SealRow(requireElement(gate, '[data-gate-seals]'));

    this.renderActs();
    this.bindEvents();
  }

  sealTheme(themeId: ThemeId): boolean {
    const added = this.seals.seal(themeId);
    this.gate.classList.toggle('is-seals-complete', this.seals.isComplete);
    return added;
  }

  hasSeal(themeId: ThemeId): boolean {
    return this.seals.has(themeId);
  }

  areSealsComplete(): boolean {
    return this.seals.isComplete;
  }

  resetSeals(): void {
    this.seals.reset();
    this.gate.classList.remove('is-seals-complete');
  }

  setActiveTheme(themeId: ThemeId): void {
    if (!this.actButtons.has(themeId)) {
      return;
    }

    this.activeTheme = themeId;

    for (const [id, button] of this.actButtons) {
      const active = id === themeId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }

    document.documentElement.dataset.gateTheme = themeId;
  }

  setVisible(visible: boolean): void {
    if (visible) {
      this.gate.hidden = false;
      this.gate.inert = false;
      this.gate.classList.remove('is-hidden');
      this.seals.setVisible(true);
      return;
    }

    this.gate.classList.add('is-hidden');
    this.gate.inert = true;

    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
    }

    this.hideTimer = window.setTimeout(() => {
      this.gate.hidden = true;
      this.hideTimer = null;
    }, 620);
  }

  showLoading(message: string): void {
    this.gate.hidden = false;
    this.gate.inert = false;
    this.gate.classList.remove('is-hidden');
    this.gate.dataset.screen = 'loading';
    this.actHost.hidden = true;
    this.seals.setVisible(false);
    this.status.textContent = message;
    this.status.hidden = false;
    this.copy.textContent = DEFAULT_COPY;
    this.copy.hidden = true;
    this.errorActions.hidden = true;
    this.actions.hidden = true;
    this.privacy.hidden = false;
    this.setBusy(true);
  }

  showError(title: string, message: string): void {
    this.gate.hidden = false;
    this.gate.inert = false;
    this.gate.classList.remove('is-hidden');
    this.gate.dataset.screen = 'error';
    this.actHost.hidden = true;
    this.seals.setVisible(false);
    this.eyebrow.textContent = '启动未完成';
    this.title.textContent = title;
    this.copy.textContent = message;
    this.copy.hidden = false;
    this.status.hidden = true;
    this.actions.hidden = true;
    this.errorActions.hidden = false;
    this.privacy.hidden = true;
    this.setBusy(false);
  }

  hide(): void {
    this.setVisible(false);
  }

  private renderActs(): void {
    this.actHost.replaceChildren();

    THEME_OPTIONS.forEach((theme, index) => {
      const meta = ACT_META[theme.id];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'gate-act';
      button.dataset.act = theme.id;
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = `
        <span class="gate-act__index">${String(index + 1).padStart(2, '0')}</span>
        <span class="gate-act__body">
          <strong class="gate-act__label">${theme.label}</strong>
          <em class="gate-act__kicker">${meta.kicker}</em>
          <span class="gate-act__hint">${meta.hint}</span>
        </span>
      `;
      this.actHost.append(button);
      this.actButtons.set(theme.id, button);
    });

    this.setActiveTheme(this.activeTheme);
  }

  private bindEvents(): void {
    this.gate.addEventListener('click', (event) => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const act = target.closest<HTMLElement>('[data-act]');

      if (act?.dataset.act) {
        const themeId = act.dataset.act as ThemeId;

        if (this.actButtons.has(themeId)) {
          this.setActiveTheme(themeId);
          this.handlers.onPreviewTheme?.(themeId);
        }

        return;
      }

      const button = target.closest<HTMLElement>('[data-action]');

      if (!button || button.matches(':disabled')) {
        return;
      }

      switch (button.dataset.action) {
        case 'start':
          this.handlers.onStart('virtual');
          break;
        case 'live':
          this.handlers.onStart('live');
          break;
        case 'pointer':
          this.handlers.onPointer();
          break;
        default:
          break;
      }
    });
  }

  private setBusy(busy: boolean): void {
    this.inner.classList.toggle('is-busy', busy);

    for (const button of this.gate.querySelectorAll<HTMLButtonElement>('button')) {
      button.disabled = busy;
    }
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
