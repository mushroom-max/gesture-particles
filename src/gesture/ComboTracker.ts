import type { ThemeId } from '../config';
import type { GestureSnapshot } from './GestureStateMachine';

export type ComboAction =
  | 'gather'
  | 'release'
  | 'push'
  | 'pull'
  | 'swipe'
  | 'spread';

interface ComboDefinition {
  steps: readonly ComboAction[];
  windowSeconds: number;
  label: string;
}

export interface ComboResult {
  step: number;
  total: number;
  progress: number;
  completed: boolean;
  justCompleted: boolean;
  remaining: number;
}

const COMBO_WINDOW_SECONDS = 7;

const COMBOS: Record<ThemeId, ComboDefinition> = {
  swords: {
    steps: ['gather', 'push', 'release'],
    windowSeconds: COMBO_WINDOW_SECONDS,
    label: '剑诀 · 收 · 出 · 开',
  },
  revival: {
    steps: ['release', 'spread', 'gather'],
    windowSeconds: COMBO_WINDOW_SECONDS,
    label: '花诀 · 绽 · 拉 · 合',
  },
  interstellar: {
    steps: ['push', 'pull', 'swipe'],
    windowSeconds: COMBO_WINDOW_SECONDS,
    label: '星诀 · 推 · 拉 · 挥',
  },
};

/**
 * 定式只读 GestureSnapshot 的离散事件，不改阈值、不改状态机。
 * 7 秒内按顺序做对三个动作，就落一枚朱印；首次正确动作才开始计时。
 */
export class ComboTracker {
  label: string;
  private steps: readonly ComboAction[];
  private readonly windowMs: number;
  private index = 0;
  private startedAt = 0;
  private previousState: GestureSnapshot['state'] = 'idle';
  private completed = false;
  private armed = false;
  private hasAnnounced = false;

  constructor(theme: ThemeId, nowSeconds: number) {
    const definition = COMBOS[theme];
    this.label = definition.label;
    this.steps = definition.steps;
    this.windowMs = definition.windowSeconds * 1000;
    this.startedAt = nowSeconds * 1000;
  }

  get currentStep(): number {
    return this.index;
  }

  get isComplete(): boolean {
    return this.completed;
  }

  observe(snapshot: GestureSnapshot, nowSeconds: number): ComboResult {
    const nowMs = nowSeconds * 1000;

    if (!this.completed && this.armed && nowMs - this.startedAt > this.windowMs) {
      this.resetProgress(nowMs);
    }

    const action = this.detect(snapshot);
    this.previousState = snapshot.state;

    if (!this.completed && action !== null) {
      if (!this.armed) {
        this.armed = true;
        this.startedAt = nowMs;
      }

      if (action === this.steps[this.index]) {
        this.index += 1;

        if (this.index >= this.steps.length) {
          this.completed = true;
        }
      }
    }

    const total = this.steps.length;
    const remaining = this.completed
      ? 0
      : Math.max(0, (this.startedAt + this.windowMs - nowMs) / 1000);

    return {
      step: this.index,
      total,
      progress: Math.min(1, this.index / total),
      completed: this.completed,
      justCompleted: this.completed && this.index === total && !this.announced(),
      remaining,
    };
  }

  reset(theme: ThemeId, nowSeconds: number): void {
    const definition = COMBOS[theme];
    this.label = definition.label;
    this.steps = definition.steps;
    this.completed = false;
    this.index = 0;
    this.armed = false;
    this.hasAnnounced = false;
    this.previousState = 'idle';
    this.startedAt = nowSeconds * 1000;
  }

  private announced(): boolean {
    if (this.completed && !this.hasAnnounced) {
      this.hasAnnounced = true;
      return false;
    }

    return this.hasAnnounced;
  }

  private detect(snapshot: GestureSnapshot): ComboAction | null {
    if (snapshot.enteredGather) {
      return 'gather';
    }

    if (snapshot.enteredRelease) {
      return 'release';
    }

    if (snapshot.enteredPush) {
      return 'push';
    }

    if (snapshot.enteredPull) {
      return 'pull';
    }

    if (snapshot.enteredSwipe) {
      return 'swipe';
    }

    if (snapshot.state === 'spread' && this.previousState !== 'spread') {
      return 'spread';
    }

    return null;
  }

  private resetProgress(nowMs: number): void {
    this.index = 0;
    this.armed = false;
    this.completed = false;
    this.hasAnnounced = false;
    this.startedAt = nowMs;
  }
}
