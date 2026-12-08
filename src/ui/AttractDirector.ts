import {
  THEME_OPTIONS,
  type ThemeId,
} from '../config';
import type { GestureSnapshot } from '../gesture/GestureStateMachine';
import type { GestureStateId } from '../config';
import type { HandGestureState } from '../particles/types';
import type { ParticleTestField } from '../scenes/ParticleTestField';
import { clamp, smoothstep } from '../utils/math';

const ACT_SECONDS = 5.2;
const MOBILE_QUERY = '(max-width: 760px)';

interface AttractHandlers {
  onAct?: (theme: ThemeId) => void;
}

/**
 * 首屏的自动导演：不等用户操作，也让三幕粒子自己演一遍。
 *
 * 它只通过场景的公开接口注入“合成手势”，不改变手势状态机的阈值或事件流；
 * 用户一旦进入体验，导演立即释放场景，交回真实输入。
 */
export class AttractDirector {
  private readonly themes: ThemeId[] = THEME_OPTIONS.map((theme) => theme.id);
  private readonly scene: ParticleTestField;
  private readonly handlers: AttractHandlers;
  private readonly maxFps: number;

  private index = 0;
  private actElapsed = 0;
  private totalTime = 0;
  private lastFrame = 0;
  private handle: number | null = null;
  private running = false;
  private pinned: ThemeId | null = null;

  private gatherFired = false;
  private releaseFired = false;
  private pushFired = false;

  private readonly snapshot: GestureSnapshot = {
    state: 'idle',
    previous: 'idle',
    enteredGather: false,
    enteredRelease: false,
    enteredSwipe: false,
    handLost: false,
    push: 0,
    pull: 0,
    enteredPush: false,
    enteredPull: false,
  };

  private readonly hand: HandGestureState = {
    present: true,
    openness: 0.3,
    fingerCount: 0,
    fingerSpread: 0.25,
    palmAngle: 0,
    palmDepth: 0,
    push: 0,
    pull: 0,
    twoHandDistance: 0,
    speed: 0.25,
  };

  constructor(
    scene: ParticleTestField,
    initialTheme: ThemeId,
    handlers: AttractHandlers = {},
  ) {
    this.scene = scene;
    this.handlers = handlers;
    const index = this.themes.indexOf(initialTheme);
    this.index = index >= 0 ? index : 0;
    this.maxFps = window.matchMedia(MOBILE_QUERY).matches ? 30 : 60;
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.lastFrame = 0;
    this.handle = requestAnimationFrame(this.frame);
    this.handlers.onAct?.(this.themes[this.index]);
  }

  pause(): void {
    if (!this.running) {
      return;
    }

    this.running = false;

    if (this.handle !== null) {
      cancelAnimationFrame(this.handle);
      this.handle = null;
    }
  }

  resume(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.lastFrame = 0;
    this.handle = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    this.pause();
    this.pinned = null;
  }

  /** 首屏点击某一幕：停在这一幕，不再自动轮播。 */
  pin(theme: ThemeId): void {
    this.pinned = theme;

    if (this.themes[this.index] === theme) {
      return;
    }

    this.switchTo(theme);
  }

  private readonly frame = (now: number): void => {
    this.handle = null;

    if (!this.running) {
      return;
    }

    if (this.lastFrame === 0) {
      this.lastFrame = now;
      this.updateScene(0);
      this.handle = requestAnimationFrame(this.frame);
      return;
    }

    const elapsed = (now - this.lastFrame) / 1000;

    if (elapsed < (1 / this.maxFps) * 0.85) {
      this.handle = requestAnimationFrame(this.frame);
      return;
    }

    this.lastFrame = now;
    const delta = clamp(elapsed, 0, 0.05);

    this.totalTime += delta;
    this.actElapsed += delta;

    if (this.actElapsed >= ACT_SECONDS) {
      if (this.pinned) {
        this.actElapsed = ACT_SECONDS;
      } else {
        const next = this.themes[(this.index + 1) % this.themes.length];
        this.switchTo(next);
      }
    }

    this.updateScene(delta);
    this.handle = requestAnimationFrame(this.frame);
  };

  private switchTo(theme: ThemeId): void {
    const index = this.themes.indexOf(theme);

    if (index < 0) {
      return;
    }

    this.index = index;
    this.actElapsed = 0;
    this.gatherFired = false;
    this.releaseFired = false;
    this.pushFired = false;
    this.scene.setTheme(theme);
    this.handlers.onAct?.(theme);
  }

  private updateScene(delta: number): void {
    const t = this.actElapsed;

    // 一条很慢的利萨如轨迹，让画面始终有呼吸，但不会抢手势的戏。
    const angle = this.totalTime * 0.52 + this.index * 2.1;
    const radius = 0.08 + 0.035 * Math.sin(this.totalTime * 0.31 + this.index);
    const focusX = clamp(0.5 + Math.cos(angle) * radius * 1.5, 0.18, 0.82);
    const focusY = clamp(0.5 + Math.sin(angle * 1.17) * radius, 0.24, 0.76);

    const open =
      smoothstep(2.25, 2.85, t) * (1 - smoothstep(4.25, 4.95, t));
    const push =
      smoothstep(3.15, 3.7, t) * (1 - smoothstep(4.1, 4.7, t));

    const openness = 0.22 + 0.72 * open;
    const state: GestureStateId =
      t >= 1.25 && t < 2.3
        ? 'gather'
        : t >= 2.3 && t < 4.35
          ? 'release'
          : 'idle';

    const previous = this.snapshot.state;
    this.snapshot.previous = previous;
    this.snapshot.state = state;
    this.snapshot.push = push;
    this.snapshot.pull = 0;

    this.snapshot.enteredGather = false;
    this.snapshot.enteredRelease = false;
    this.snapshot.enteredPush = false;
    this.snapshot.handLost = false;

    if (!this.gatherFired && t >= 1.3) {
      this.gatherFired = true;
      this.snapshot.enteredGather = state === 'gather';
    }

    if (!this.releaseFired && t >= 2.45) {
      this.releaseFired = true;
      this.snapshot.enteredRelease = true;
    }

    if (!this.pushFired && t >= 3.45) {
      this.pushFired = true;
      this.snapshot.enteredPush = true;
    }

    this.hand.present = true;
    this.hand.openness = openness;
    this.hand.fingerCount = state === 'release' ? 5 : 0;
    this.hand.fingerSpread = state === 'release' ? 0.9 : 0.2;
    this.hand.palmAngle = Math.sin(this.totalTime * 0.55) * 0.14;
    this.hand.palmDepth = Math.sin(this.totalTime * 0.42) * 0.3;
    this.hand.push = push;
    this.hand.pull = 0;
    this.hand.twoHandDistance = push * 0.45;
    this.hand.speed = 0.25 + 0.45 * Math.abs(Math.cos(this.totalTime * 0.4));

    this.scene.setPointerFocus({ x: focusX, y: focusY });
    this.scene.setGesture(this.snapshot, this.hand);
    this.scene.update(delta);
    this.scene.render();
  }
}
