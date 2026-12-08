import { Vector2, Vector3 } from 'three';
import type { FieldContext, ParticleLayer } from '../particles/types';
import { BackdropLayer } from '../particles/BackdropLayer';
import { BokehLayer } from '../particles/BokehLayer';
import { DeepSpaceLayer } from '../particles/interstellar/DeepSpaceLayer';
import { RingWaveLayer } from '../particles/interstellar/RingWaveLayer';
import { SolarSystemLayer } from '../particles/interstellar/SolarSystemLayer';
import { WarpCoreLayer } from '../particles/interstellar/WarpCoreLayer';
import { WormholeLayer } from '../particles/interstellar/WormholeLayer';
import { clamp, expSmooth } from '../utils/math';
import {
  BLOOM_LAYER,
  type ParticleTheme,
  type SwipeGesture,
  type ThemeGrading,
  type ThemeView,
} from './Theme';

/** 1–5 指聚焦的行星 id（水星/火星/地球/土星/木星）。 */
const PLANET_BY_FINGER = [1, 4, 3, 6, 5] as const;

export class InterstellarTheme implements ParticleTheme {
  readonly id = 'interstellar';
  readonly layers: ParticleLayer[];
  readonly grading: ThemeGrading = {
    exposure: 0.97,
    bloomStrength: 0.84,
    bloomRadius: 0.42,
    bloomThreshold: 0.1,
    vignette: 0.44,
    aberration: 0.0024,
    grain: 0.014,
    accent: '#74e0e2',
    cameraDrift: 0.014,
  };

  private readonly backdrop: BackdropLayer;
  private readonly bokeh: BokehLayer;
  private readonly deepSpace: DeepSpaceLayer;
  private readonly solarSystem: SolarSystemLayer;
  private readonly wormhole: WormholeLayer;
  private readonly core: WarpCoreLayer;
  private readonly ringWave: RingWaveLayer;

  private readonly warpDir = new Vector2(0, 1);
  private readonly lastCenter = new Vector3();
  private assembly = 1;
  private warp = 0;
  private impulse = 0;
  private tunnel = 0;
  private gather = 0;
  private spread = 0;
  private push = 0;
  private detail = 0.55;
  private focusPlanet = -1;

  constructor(private readonly view: ThemeView) {
    this.backdrop = new BackdropLayer(view, {
      colorA: '#02040c',
      colorB: '#211848',
      accent: '#4bafc4',
      pattern: 'cosmos',
      intensity: 0.72,
      opacity: 0.4,
    });
    this.bokeh = new BokehLayer(
      view,
      view.pixelRatio,
      {
        colorA: '#4769b8',
        colorB: '#8f6bd8',
        accent: '#74e0e2',
      },
      0x6a2fb1,
    );
    this.deepSpace = new DeepSpaceLayer(view);
    this.solarSystem = new SolarSystemLayer(view.pixelRatio, view.density);
    this.wormhole = new WormholeLayer(view.pixelRatio, view.density);
    this.core = new WarpCoreLayer(view.pixelRatio, view.density);
    this.ringWave = new RingWaveLayer(view.pixelRatio, view.density);

    this.core.object.layers.set(BLOOM_LAYER);
    this.layers = [
      this.backdrop,
      this.bokeh,
      this.deepSpace,
      this.wormhole,
      this.solarSystem,
      this.core,
      this.ringWave,
    ];
  }

  setAssembly(progress: number): void {
    this.assembly = clamp(progress, 0, 1);
  }

  update(context: FieldContext): void {
    const dt = context.delta;
    const body = this.assembly;
    const speed = context.focusVelocity.length();

    if (speed > 0.1) {
      this.warpDir.set(
        context.focusVelocity.x / speed,
        context.focusVelocity.y / speed,
      );
    }

    this.impulse *= Math.exp(-dt / 0.42);
    const speedWarp = clamp((speed - 0.7) / 3.2, 0, 1);
    this.warp = expSmooth(
      this.warp,
      Math.max(speedWarp, this.impulse),
      dt,
      0.14,
    );

    const handSpread = context.hand.fingerSpread;
    this.tunnel = expSmooth(
      this.tunnel,
      Math.max(
        context.gesture === 'spread' ? 1 : 0,
        handSpread * 0.34,
      ),
      dt,
      0.55,
    );
    this.gather = expSmooth(
      this.gather,
      context.gesture === 'gather' ? 1 : 0,
      dt,
      0.3,
    );
    this.spread = expSmooth(
      this.spread,
      (context.gesture === 'spread' ? 1 : 0) + handSpread * 0.2,
      dt,
      0.55,
    );
    this.push = expSmooth(this.push, context.hand.push, dt, 0.13);
    this.detail = expSmooth(
      this.detail,
      clamp(
        0.5 +
          this.push * 0.5 +
          (context.gesture === 'release' ? 0.12 : 0) +
          (context.hand.fingerCount > 0 ? 0.06 : 0),
        0.5,
        1,
      ) * (0.25 + 0.75 * body),
      dt,
      0.2,
    );

    this.lastCenter.copy(context.focus);

    this.deepSpace.setState(
      context.focus,
      this.warp,
      this.warpDir,
      this.tunnel,
      this.gather,
    );
    const coreVisibility = this.focusPlanet >= 0 ? 0 : 1;
    this.wormhole.setState(
      context.focus,
      this.gather,
      this.tunnel,
      coreVisibility * body,
    );
    this.solarSystem.setState({
      push: this.push,
      gather: this.gather,
      spread: this.spread,
      detail: this.detail,
      focusPlanet: this.focusPlanet,
      warp: this.warp,
      opacity: body,
    });
    this.core.setState(
      context.focus,
      (0.24 + this.gather * 0.9 + this.warp * 0.35 + this.push * 0.45) *
        coreVisibility *
        body,
      coreVisibility * body,
    );

    this.deepSpace.update(context);
    this.wormhole.update(context);
    this.solarSystem.update(context);
    this.core.update(context);
    this.ringWave.update(context);
    this.backdrop.update(context);
    this.bokeh.update(context);
  }

  onSwipe(gesture: SwipeGesture): void {
    this.impulse = 1;
    const speed = Math.hypot(gesture.velocity.x, gesture.velocity.y);

    if (speed > 0.0001) {
      this.warpDir.set(
        gesture.velocity.x / speed,
        gesture.velocity.y / speed,
      );
    }
  }

  onOpen(): void {
    this.ringWave.emit(this.lastCenter);
    this.impulse = Math.max(this.impulse, 0.55);
  }

  onPush(): void {
    this.ringWave.emit(this.lastCenter);
    this.impulse = 1.4;
    this.view.requestShake?.(0.5);
  }

  onFingerCountChange(count: number): void {
    this.focusPlanet =
      count >= 1 && count <= 5 ? PLANET_BY_FINGER[count - 1] : -1;
  }

  reset(): void {
    this.assembly = 1;
    this.warp = 0;
    this.impulse = 0;
    this.tunnel = 0;
    this.gather = 0;
    this.spread = 0;
    this.push = 0;
    this.detail = 0.55;
    this.focusPlanet = -1;
    this.ringWave.clear();
    this.lastCenter.set(0, 0, 0);
  }

  resize(aspect: number, pixelRatio: number): void {
    this.backdrop.resize(aspect, pixelRatio);
    this.bokeh.resize(aspect, pixelRatio);
    this.wormhole.resize(aspect, pixelRatio);
    this.solarSystem.resize(aspect, pixelRatio);
    this.core.resize(aspect, pixelRatio);
    this.ringWave.resize(aspect, pixelRatio);
  }

  dispose(): void {
    for (const layer of this.layers) {
      layer.dispose();
    }
  }
}
