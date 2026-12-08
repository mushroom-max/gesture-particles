import type { GestureStateId } from '../config';
import { clamp } from '../utils/math';

export interface ReticleInput {
  x: number;
  y: number;
  present: boolean;
  fist: number;
  openness: number;
  push: number;
  state: GestureStateId;
  pointer: boolean;
  deltaSeconds: number;
}

const RING_RADIUS = 44;
const PUSH_RADIUS = 32;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const PUSH_CIRCUMFERENCE = 2 * Math.PI * PUSH_RADIUS;

/**
 * 掌心准星：把手的位置、可触发程度和前推强度画在粒子之上。
 *
 * 这里只读连续量，不参与任何手势判定；离散状态仅用于文案提示。
 * 指针模式复用同一个准星，保证两种输入的手感一致。
 */
export class GestureReticle {
  private readonly root: HTMLElement;
  private readonly progress: SVGCircleElement;
  private readonly pushRing: SVGCircleElement;
  private readonly label: HTMLElement;

  private visible = false;
  private x = 0.5;
  private y = 0.5;
  private lastLabel = '';
  private hiddenSince = 0;

  constructor(host: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'gesture-reticle';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <span class="gesture-reticle__halo"></span>
      <svg class="gesture-reticle__svg" viewBox="0 0 120 120" aria-hidden="true">
        <circle class="gesture-reticle__track" cx="60" cy="60" r="${RING_RADIUS}" />
        <circle class="gesture-reticle__progress" cx="60" cy="60" r="${RING_RADIUS}" />
        <circle class="gesture-reticle__push-track" cx="60" cy="60" r="${PUSH_RADIUS}" />
        <circle class="gesture-reticle__push" cx="60" cy="60" r="${PUSH_RADIUS}" />
        <circle class="gesture-reticle__dot" cx="60" cy="60" r="2.4" />
      </svg>
      <span class="gesture-reticle__label"></span>
    `;
    host.append(root);

    this.root = root;
    this.progress = requireElement(root, '.gesture-reticle__progress');
    this.pushRing = requireElement(root, '.gesture-reticle__push');
    this.label = requireElement(root, '.gesture-reticle__label');
    this.setProgress(0);
    this.setPush(0);
  }

  show(): void {
    if (this.visible) {
      return;
    }

    this.visible = true;
    this.hiddenSince = 0;
    this.root.classList.add('is-visible');
  }

  hide(): void {
    if (!this.visible) {
      return;
    }

    this.visible = false;
    this.hiddenSince = performance.now();
    this.root.classList.remove('is-visible');
    this.setLabel('');
  }

  update(input: ReticleInput): void {
    if (!input.present) {
      this.hide();
      return;
    }

    this.show();

    const dt = Math.max(input.deltaSeconds, 1 / 240);
    const snap = this.hiddenSince === 0 || performance.now() - this.hiddenSince > 420;
    const k = snap ? 1 : 1 - Math.exp(-dt / 0.05);

    this.x += (clamp(input.x, 0, 1) - this.x) * k;
    this.y += (clamp(input.y, 0, 1) - this.y) * k;

    const px = this.x * window.innerWidth;
    const py = this.y * window.innerHeight;
    this.root.style.transform = `translate3d(${px}px, ${py}px, 0)`;

    if (input.pointer) {
      const pointerProgress =
        input.state === 'gather'
          ? 0.92
          : input.state === 'release'
            ? 1
            : input.state === 'spread'
              ? 0.72
              : input.state === 'swipe'
                ? 0.55
                : 0;
      this.setProgress(pointerProgress);
      this.setPush(clamp(input.push, 0, 1));
      this.setLabel(
        input.push > 0.18
          ? '前推'
          : input.state === 'gather'
            ? '按住 · 聚拢'
            : input.state === 'release'
              ? '张开 · 绽放'
              : input.state === 'spread'
                ? '拉开 · 扩张'
                : input.state === 'swipe'
                  ? '挥手 · 拖尾'
                  : '拖动 · 引导',
      );
      this.root.dataset.state = input.state;
      return;
    }

    // 握拳与张手都连续显示，用户能看到“离触发还差多少”。
    const gather = input.fist > 0.18 ? input.fist : 0;
    const open = input.openness > 0.3 ? input.openness : 0;
    const progress = Math.max(gather, open);

    this.setProgress(progress);
    this.setPush(clamp(input.push, 0, 1));

    if (input.push > 0.18) {
      this.setLabel('双掌前推');
    } else if (input.state === 'gather') {
      this.setLabel('握拳 · 收拢');
    } else if (input.state === 'release') {
      this.setLabel('张手 · 绽放');
    } else if (input.state === 'spread') {
      this.setLabel('双手拉开');
    } else if (input.state === 'swipe') {
      this.setLabel('挥手');
    } else if (gather > 0.18) {
      this.setLabel('握拳 · 待触发');
    } else if (open > 0.3) {
      this.setLabel('张手 · 待触发');
    } else {
      this.setLabel('');
    }

    this.root.dataset.state = input.state;
  }

  dispose(): void {
    this.root.remove();
  }

  private setProgress(value: number): void {
    const sweep = clamp(value, 0, 1) * RING_CIRCUMFERENCE;
    this.progress.style.strokeDasharray = `${sweep} ${RING_CIRCUMFERENCE}`;
  }

  private setPush(value: number): void {
    const sweep = clamp(value, 0, 1) * PUSH_CIRCUMFERENCE;
    this.pushRing.style.strokeDasharray = `${sweep} ${PUSH_CIRCUMFERENCE}`;
    this.root.classList.toggle('is-pushing', value > 0.18);
  }

  private setLabel(text: string): void {
    if (text === this.lastLabel) {
      return;
    }

    this.lastLabel = text;
    this.label.textContent = text;
    this.root.classList.toggle('has-label', text.length > 0);
  }
}

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}
