import type { GestureStateId } from '../config';
import type { SwipeDirection, Vec2 } from '../handTracking/handTypes';

export interface DebugSnapshot {
  source: 'camera' | 'pointer';
  handCount: number;
  landmarkCount: number;
  palm: Vec2 | null;
  indexTip: Vec2 | null;
  fist: number | null;
  openness: number | null;
  speed: number | null;
  direction: SwipeDirection | null;
  twoHandDistance: number | null;
  fingerCount: number;
  fingerSpread: number;
  push: number;
  gesture: GestureStateId;
  detectionFps: number | null;
  renderFps: number;
}

/**
 * 角落的极小调试文字。只显示数值，不做面板。
 */
export class DebugHud {
  private hintState: string | null = null;

  constructor(
    private readonly debugElement: HTMLElement,
    private readonly hintElement: HTMLElement,
  ) {}

  show(): void {
    this.debugElement.hidden = false;
  }

  hide(): void {
    this.debugElement.hidden = true;
    this.setHint(null);
  }

  update(snapshot: DebugSnapshot): void {
    const lines = [
      `src    ${snapshot.source}   hands ${snapshot.handCount}   pts ${snapshot.landmarkCount}`,
      `palm   ${formatPoint(snapshot.palm)}`,
      `tip    ${formatPoint(snapshot.indexTip)}`,
      `fist   ${formatNumber(snapshot.fist, 2)}   open ${formatNumber(snapshot.openness, 2)}`,
      `speed  ${formatNumber(snapshot.speed, 2)}/s   dir ${formatDirection(snapshot.direction)}`,
      `span   ${formatNumber(snapshot.twoHandDistance, 2)}   fingers ${snapshot.fingerCount}   spread ${snapshot.fingerSpread.toFixed(2)}`,
      `push   ${snapshot.push.toFixed(2)}   gesture ${snapshot.gesture}`,
      `fps    det ${formatNumber(snapshot.detectionFps, 1)}   render ${snapshot.renderFps.toFixed(1)}`,
    ];

    this.debugElement.textContent = lines.join('\n');
  }

  setHint(message: string | null): void {
    if (this.hintState === message) {
      return;
    }

    this.hintState = message;
    this.hintElement.hidden = message === null;

    if (message !== null) {
      this.hintElement.textContent = message;
    }
  }
}

function formatPoint(point: Vec2 | null): string {
  if (!point) {
    return '—';
  }

  return `${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
}

function formatNumber(value: number | null, digits: number): string {
  return value === null ? '—' : value.toFixed(digits);
}

function formatDirection(direction: SwipeDirection | null): string {
  switch (direction) {
    case 'left':
      return '←';
    case 'right':
      return '→';
    case 'up':
      return '↑';
    case 'down':
      return '↓';
    case 'none':
      return '—';
    default:
      return '—';
  }
}
