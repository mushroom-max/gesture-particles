import {
  GESTURE_CONFIG,
  type GestureStateId,
} from '../config/gesture.config';
import { clamp, expSmooth } from '../utils/math';

export interface GestureObservation {
  handVisible: boolean;
  fist: number;
  openness: number;
  twoHandDistance: number | null;
  /** 双手平均靠近程度，-1..1，正值表示更靠近镜头。 */
  twoHandDepth: number;
  /** 双手尺度变化速度，约 1/秒，正值表示正在前推。 */
  twoHandDepthVelocity: number;
  /** 手掌在显示空间中的移动速度（约归一化距离/秒）。 */
  speed: number;
  /** 秒。使用单调递增的渲染时间或 performance.now()/1000。 */
  now: number;
  /** 秒，当前帧与上一帧的间隔。 */
  deltaSeconds: number;
}

export interface GestureSnapshot {
  state: GestureStateId;
  previous: GestureStateId;
  enteredGather: boolean;
  enteredRelease: boolean;
  enteredSwipe: boolean;
  handLost: boolean;
  /** 0..1，双手前推强度，连续值，主题可用来放大/details。 */
  push: number;
  /** 0..1，双手后拉强度。 */
  pull: number;
  enteredPush: boolean;
  enteredPull: boolean;
}

interface TransitionEvents {
  enteredGather: boolean;
  enteredRelease: boolean;
  enteredSwipe: boolean;
  handLost: boolean;
  enteredPush: boolean;
  enteredPull: boolean;
}

/**
 * 稳定的手势状态机。
 *
 * 持续状态：idle / gather / release / spread。
 * 瞬时动作：swipe，保留一个很短的视觉窗口，但只触发一次 onSwipe。
 * 正交通道：push / pull，来自双手靠近/远离镜头的连续强度，
 * 不改变主状态，只给主题提供“放大 / 收缩”的连续量和一个一次性事件。
 */
export class GestureStateMachine {
  private state: GestureStateId = 'idle';
  private stateStartedAt = 0;

  private candidate: GestureStateId = 'idle';
  private candidateSince = 0;

  private swipeAboveSince: number | null = null;
  private swipeArmed = true;
  private lastSwipeAt = -Infinity;
  private stateBeforeSwipe: GestureStateId | null = null;

  private push = 0;
  private pull = 0;
  private pushAboveSince: number | null = null;
  private pullAboveSince: number | null = null;
  private pushArmed = true;
  private pullArmed = true;
  private lastPushAt = -Infinity;

  private absenceStartedAt: number | null = null;
  private handWasVisible = false;
  private awaitingBaseline = true;

  get current(): GestureStateId {
    return this.state;
  }

  reset(): void {
    this.state = 'idle';
    this.stateStartedAt = 0;
    this.candidate = 'idle';
    this.candidateSince = 0;
    this.swipeAboveSince = null;
    this.swipeArmed = true;
    this.lastSwipeAt = -Infinity;
    this.stateBeforeSwipe = null;
    this.push = 0;
    this.pull = 0;
    this.pushAboveSince = null;
    this.pullAboveSince = null;
    this.pushArmed = true;
    this.pullArmed = true;
    this.lastPushAt = -Infinity;
    this.absenceStartedAt = null;
    this.handWasVisible = false;
    this.awaitingBaseline = true;
  }

  update(input: GestureObservation): GestureSnapshot {
    const previous = this.state;
    const dt = clamp(input.deltaSeconds, 0, 0.05);
    const events: TransitionEvents = {
      enteredGather: false,
      enteredRelease: false,
      enteredSwipe: false,
      handLost: false,
      enteredPush: false,
      enteredPull: false,
    };

    this.updateDepthChannels(input, dt, events);

    // 速度回落后才允许下一次挥手，避免一次连续动作反复触发。
    if (input.speed <= GESTURE_CONFIG.swipeExitSpeed) {
      this.swipeArmed = true;
      this.swipeAboveSince = null;
    }

    if (!input.handVisible) {
      if (this.handWasVisible) {
        this.handWasVisible = false;
        this.absenceStartedAt = input.now;
        this.swipeAboveSince = null;
      } else if (this.absenceStartedAt === null) {
        this.absenceStartedAt = input.now;
      }

      const missingFor = input.now - (this.absenceStartedAt ?? input.now);

      if (missingFor >= GESTURE_CONFIG.handLostGraceSeconds) {
        if (this.state !== 'idle') {
          this.state = 'idle';
          this.stateStartedAt = input.now;
          events.handLost = true;
        }

        this.awaitingBaseline = true;
        this.stateBeforeSwipe = null;
        this.candidate = 'idle';
        this.candidateSince = input.now;
      }

      return this.toSnapshot(previous, events);
    }

    this.absenceStartedAt = null;

    // 手重新出现时先接受当前姿态，但不触发 release/swipe 等一次性事件。
    if (!this.handWasVisible || this.awaitingBaseline) {
      this.handWasVisible = true;
      this.awaitingBaseline = false;

      const baseline = this.resolveSustainedState(input);

      this.state = baseline;
      this.stateStartedAt = input.now;
      this.candidate = baseline;
      this.candidateSince = input.now;
      this.swipeAboveSince = null;
      this.stateBeforeSwipe = null;

      return this.toSnapshot(previous, events);
    }

    // swipe 是短时间的瞬时状态，期间不再响应握拳/张开的切换。
    if (
      this.state === 'swipe' &&
      input.now - this.stateStartedAt < GESTURE_CONFIG.swipeStateSeconds
    ) {
      return this.toSnapshot(previous, events);
    }

    const sustained = this.resolveSustainedState(input);

    // 挥手结束后如果姿态没变，直接恢复原状态，不重复触发 release/gather。
    if (this.state === 'swipe' && this.stateBeforeSwipe !== null) {
      if (sustained === this.stateBeforeSwipe) {
        this.state = sustained;
        this.stateStartedAt = input.now;
        this.candidate = sustained;
        this.candidateSince = input.now;
        this.stateBeforeSwipe = null;

        return this.toSnapshot(previous, events);
      }

      this.stateBeforeSwipe = null;
    }

    const canSwipe = sustained !== 'spread' && this.state !== 'spread';

    if (canSwipe && input.speed >= GESTURE_CONFIG.swipeEnterSpeed) {
      if (this.swipeAboveSince === null) {
        this.swipeAboveSince = input.now;
      }

      const swipeHeld =
        input.now - this.swipeAboveSince >=
        GESTURE_CONFIG.swipeConfirmSeconds;
      const cooldownReady =
        input.now - this.lastSwipeAt >=
        GESTURE_CONFIG.swipeCooldownSeconds;

      if (this.swipeArmed && swipeHeld && cooldownReady) {
        this.swipeArmed = false;
        this.swipeAboveSince = null;
        this.lastSwipeAt = input.now;
        this.stateBeforeSwipe = this.state;
        this.transitionTo('swipe', input.now, events);

        return this.toSnapshot(previous, events);
      }
    }

    if (sustained !== this.state) {
      if (sustained !== this.candidate) {
        this.candidate = sustained;
        this.candidateSince = input.now;
      }

      const candidateHeld =
        input.now - this.candidateSince >=
        GESTURE_CONFIG.stateConfirmSeconds;
      const minStateHeld =
        input.now - this.stateStartedAt >=
        GESTURE_CONFIG.minStateSeconds;

      if (candidateHeld && minStateHeld) {
        this.transitionTo(sustained, input.now, events);
      }
    } else {
      this.candidate = this.state;
      this.candidateSince = input.now;
    }

    return this.toSnapshot(previous, events);
  }

  /**
   * push/pull 是一条和主状态正交的连续通道。
   * 双手同时靠近镜头时 push 上升，主题据此放大特效、揭示更多细节；
   * 跨过进入阈值时只派发一次 enteredPush，避免持续前推不断触发巨剑。
   */
  private updateDepthChannels(
    input: GestureObservation,
    dt: number,
    events: TransitionEvents,
  ): void {
    const closeTarget = input.handVisible
      ? clamp(
          Math.max(0, input.twoHandDepth) * 0.78 +
            Math.max(0, input.twoHandDepthVelocity) * 0.42,
          0,
          1,
        )
      : 0;
    const farTarget = input.handVisible
      ? clamp(
          Math.max(0, -input.twoHandDepth) * 0.78 +
            Math.max(0, -input.twoHandDepthVelocity) * 0.42,
          0,
          1,
        )
      : 0;

    this.push = expSmooth(this.push, closeTarget, dt, 0.14);
    this.pull = expSmooth(this.pull, farTarget, dt, 0.16);

    if (this.push <= GESTURE_CONFIG.pushExit) {
      this.pushArmed = true;
      this.pushAboveSince = null;
    }

    if (this.pull <= GESTURE_CONFIG.pullExit) {
      this.pullArmed = true;
      this.pullAboveSince = null;
    }

    if (this.push >= GESTURE_CONFIG.pushEnter) {
      this.pushAboveSince ??= input.now;
      const held =
        input.now - this.pushAboveSince >= GESTURE_CONFIG.pushConfirmSeconds;
      const cooldownReady =
        input.now - this.lastPushAt >= GESTURE_CONFIG.pushCooldownSeconds;

      if (this.pushArmed && held && cooldownReady) {
        this.pushArmed = false;
        this.pushAboveSince = null;
        this.lastPushAt = input.now;
        events.enteredPush = true;
      }
    } else {
      this.pushAboveSince = null;
    }

    if (this.pull >= GESTURE_CONFIG.pullEnter) {
      this.pullAboveSince ??= input.now;
      const held =
        input.now - this.pullAboveSince >= GESTURE_CONFIG.pullConfirmSeconds;

      if (this.pullArmed && held) {
        this.pullArmed = false;
        this.pullAboveSince = null;
        events.enteredPull = true;
      }
    } else {
      this.pullAboveSince = null;
    }
  }

  private resolveSustainedState(
    input: Pick<
      GestureObservation,
      'fist' | 'openness' | 'twoHandDistance'
    >,
  ): GestureStateId {
    const spreadThreshold =
      this.state === 'spread'
        ? GESTURE_CONFIG.spreadExitDistance
        : GESTURE_CONFIG.spreadEnterDistance;

    if (
      input.twoHandDistance !== null &&
      input.twoHandDistance >= spreadThreshold
    ) {
      return 'spread';
    }

    const fistThreshold =
      this.state === 'gather'
        ? GESTURE_CONFIG.fistExit
        : GESTURE_CONFIG.fistEnter;

    if (input.fist >= fistThreshold) {
      return 'gather';
    }

    const openThreshold =
      this.state === 'release'
        ? GESTURE_CONFIG.openExit
        : GESTURE_CONFIG.openEnter;

    if (input.openness >= openThreshold) {
      return 'release';
    }

    return 'idle';
  }

  private transitionTo(
    next: GestureStateId,
    now: number,
    events: TransitionEvents,
  ): void {
    const from = this.state;

    this.state = next;
    this.stateStartedAt = now;
    this.candidate = next;
    this.candidateSince = now;

    if (next === 'gather') {
      events.enteredGather = true;
    } else if (next === 'release' && from !== 'spread' && from !== 'swipe') {
      // spread 收回或 swipe 结束时不要补发一次“张开爆发”。
      events.enteredRelease = true;
    } else if (next === 'swipe') {
      events.enteredSwipe = true;
    }
  }

  private toSnapshot(
    previous: GestureStateId,
    events: TransitionEvents,
  ): GestureSnapshot {
    return {
      state: this.state,
      previous,
      enteredGather: events.enteredGather,
      enteredRelease: events.enteredRelease,
      enteredSwipe: events.enteredSwipe,
      handLost: events.handLost,
      push: this.push,
      pull: this.pull,
      enteredPush: events.enteredPush,
      enteredPull: events.enteredPull,
    };
  }
}
