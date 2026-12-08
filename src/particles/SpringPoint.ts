import { Vector3 } from 'three';

/**
 * 轻微欠阻尼的三维弹簧。
 * 手停下后会有很短的余韵，而不是立刻贴死在目标点上。
 */
export class SpringPoint {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  private readonly target = new Vector3();
  private hasTarget = false;

  private readonly omega = 12.5;
  private readonly dampingRatio = 0.86;

  setTarget(x: number, y: number, z = 0, snap = false): void {
    this.target.set(x, y, z);
    this.hasTarget = true;

    if (snap) {
      this.position.copy(this.target);
      this.velocity.set(0, 0, 0);
    }
  }

  clear(): void {
    this.hasTarget = false;
    this.velocity.set(0, 0, 0);
  }

  update(deltaSeconds: number): void {
    if (!this.hasTarget) {
      this.velocity.set(0, 0, 0);
      return;
    }

    const steps = Math.min(8, Math.max(1, Math.ceil(deltaSeconds / (1 / 120))));
    const step = deltaSeconds / steps;
    const damping = 2 * this.dampingRatio * this.omega;
    const omegaSquared = this.omega * this.omega;

    for (let i = 0; i < steps; i += 1) {
      const ax =
        (this.target.x - this.position.x) * omegaSquared -
        this.velocity.x * damping;
      const ay =
        (this.target.y - this.position.y) * omegaSquared -
        this.velocity.y * damping;
      const az =
        (this.target.z - this.position.z) * omegaSquared -
        this.velocity.z * damping;

      this.velocity.x += ax * step;
      this.velocity.y += ay * step;
      this.velocity.z += az * step;
      this.position.x += this.velocity.x * step;
      this.position.y += this.velocity.y * step;
      this.position.z += this.velocity.z * step;
    }
  }
}
