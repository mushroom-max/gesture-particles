import type { Vec3 } from './handTypes';

interface OneEuroOptions {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

/**
 * One Euro Filter: 静止时强平滑，快速移动时降低平滑以减小延迟。
 * 参考 https://gery.casiez.net/1euro/
 */
export class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private timePrev = 0;

  constructor(private readonly options: OneEuroOptions) {}

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
    this.timePrev = 0;
  }

  filter(value: number, timeSeconds: number): number {
    if (this.xPrev === null) {
      this.xPrev = value;
      this.timePrev = timeSeconds;
      return value;
    }

    const dt = Math.max(timeSeconds - this.timePrev, 1 / 1000);
    const dx = (value - this.xPrev) / dt;
    const edx = lowPass(dx, this.dxPrev, alpha(this.options.dCutoff, dt));
    const cutoff = this.options.minCutoff + this.options.beta * Math.abs(edx);
    const filtered = lowPass(value, this.xPrev, alpha(cutoff, dt));

    this.xPrev = filtered;
    this.dxPrev = edx;
    this.timePrev = timeSeconds;

    return filtered;
  }
}

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

function lowPass(value: number, previous: number, alphaValue: number): number {
  return alphaValue * value + (1 - alphaValue) * previous;
}

/** 对 21 个关键点的 x/y 做 One Euro 平滑；z 保留原值。 */
export class LandmarkSmoother {
  private readonly filters: OneEuroFilter[];

  constructor(options: OneEuroOptions, landmarkCount = 21) {
    this.filters = Array.from(
      { length: landmarkCount * 2 },
      () => new OneEuroFilter(options),
    );
  }

  reset(): void {
    for (const filter of this.filters) {
      filter.reset();
    }
  }

  filter(landmarks: readonly Vec3[], timeSeconds: number): Vec3[] {
    return landmarks.map((landmark, index) => {
      const xFilter = this.filters[index * 2];
      const yFilter = this.filters[index * 2 + 1];

      return {
        x: xFilter.filter(landmark.x, timeSeconds),
        y: yFilter.filter(landmark.y, timeSeconds),
        z: landmark.z,
      };
    });
  }
}
