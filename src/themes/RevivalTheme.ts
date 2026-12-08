import { Vector2, Vector3 } from 'three';
import type { FieldContext, ParticleLayer } from '../particles/types';
import { BackdropLayer } from '../particles/BackdropLayer';
import { BokehLayer } from '../particles/BokehLayer';
import { FlowerGardenLayer } from '../particles/revival/FlowerGardenLayer';
import { PetalDriftLayer } from '../particles/revival/PetalDriftLayer';
import { RevivalDustLayer } from '../particles/revival/RevivalDustLayer';
import { RevivalMistLayer } from '../particles/revival/RevivalMistLayer';
import { RevivalVineLayer } from '../particles/revival/RevivalVineLayer';
import { clamp, expSmooth } from '../utils/math';
import type {
  ParticleTheme,
  SwipeGesture,
  ThemeGrading,
  ThemeView,
} from './Theme';

const SPECIES_BY_FINGER = [0, 1, 2, 3, 4] as const;

export class RevivalTheme implements ParticleTheme {
  readonly id = 'revival';
  readonly layers: ParticleLayer[];
  readonly grading: ThemeGrading = {
    exposure: 1.05,
    bloomStrength: 0.64,
    bloomRadius: 0.58,
    bloomThreshold: 0.17,
    vignette: 0.32,
    aberration: 0.0012,
    grain: 0.008,
    accent: '#f0dca8',
    cameraDrift: 0.026,
  };

  private readonly backdrop: BackdropLayer;
  private readonly bokeh: BokehLayer;
  private readonly mist: RevivalMistLayer;
  private readonly garden: FlowerGardenLayer;
  private readonly petals: PetalDriftLayer;
  private readonly vines: RevivalVineLayer;
  private readonly dust: RevivalDustLayer;

  private readonly blooms = [0.3, 0.3, 0.3, 0.3, 0.3];
  private readonly wind = new Vector2();
  private readonly lastCenter = new Vector3();

  private assembly = 1;
  private gather = 0;
  private release = 0;
  private spread = 0;
  private push = 0;
  private detail = 0.42;
  private grow = 1;
  private petalBurst = 0;

  constructor(view: ThemeView) {
    this.backdrop = new BackdropLayer(view, {
      colorA: '#06130e',
      colorB: '#54745a',
      accent: '#dcc999',
      pattern: 'garden',
      intensity: 0.78,
      opacity: 0.32,
    });
    this.bokeh = new BokehLayer(
      view,
      view.pixelRatio,
      {
        colorA: '#84ad82',
        colorB: '#f0dca8',
        accent: '#fff6df',
      },
      0x2f7a51,
    );
    this.mist = new RevivalMistLayer(view, view.pixelRatio);
    this.garden = new FlowerGardenLayer(view.pixelRatio, view.density);
    this.petals = new PetalDriftLayer(view.pixelRatio, view.density);
    this.vines = new RevivalVineLayer(view.pixelRatio, view.density * 0.85);
    this.dust = new RevivalDustLayer(view.pixelRatio, view.density);

    this.layers = [
      this.backdrop,
      this.bokeh,
      this.mist,
      this.vines,
      this.garden,
      this.petals,
      this.dust,
    ];
  }

  setAssembly(progress: number): void {
    this.assembly = clamp(progress, 0, 1);
  }

  update(context: FieldContext): void {
    const dt = context.delta;
    const body = this.assembly;
    this.lastCenter.copy(context.focus);

    this.gather = expSmooth(
      this.gather,
      context.gesture === 'gather' ? 1 : 0,
      dt,
      0.42,
    );
    this.release = expSmooth(
      this.release,
      context.gesture === 'release' ? 1 : 0,
      dt,
      0.5,
    );
    this.spread = expSmooth(
      this.spread,
      context.gesture === 'spread' ? 1 : 0,
      dt,
      0.7,
    );
    this.push = expSmooth(this.push, context.hand.push, dt, 0.14);

    const open = context.hand.openness;
    const handSpread = context.hand.fingerSpread;
    const baseBloom = clamp(
      0.3 + open * 0.3 + this.release * 0.5 + this.push * 0.12 +
        handSpread * 0.08,
      0.06,
      1,
    );
    const selected =
      context.hand.fingerCount >= 1 && context.hand.fingerCount <= 5
        ? SPECIES_BY_FINGER[context.hand.fingerCount - 1]
        : -1;

    for (let i = 0; i < this.blooms.length; i += 1) {
      let target = baseBloom;

      if (selected === i) {
        target = clamp(0.95 + open * 0.15 + this.push * 0.1, 0, 1.12);
      } else if (selected >= 0) {
        target *= 0.6;
      }

      if (this.gather > 0.2) {
        target *= 1 - this.gather * 0.94;
      }

      if (this.spread > 0.2) {
        target += this.spread * 0.12;
      }

      target *= 0.12 + 0.88 * body;

      this.blooms[i] = expSmooth(
        this.blooms[i],
        clamp(target, 0.04, 1.1),
        dt,
        0.46 + i * 0.035,
      );
    }

    this.detail = expSmooth(
      this.detail,
      clamp(
        0.34 + this.release * 0.24 + this.push * 0.42 + open * 0.1,
        0.34,
        1,
      ) * (0.2 + 0.8 * body),
      dt,
      0.22,
    );
    this.grow = expSmooth(
      this.grow,
      (1 +
        this.spread * 0.2 +
        this.push * 0.24 +
        handSpread * 0.08 -
        this.gather * 0.05) *
        (0.18 + 0.82 * body),
      dt,
      0.3,
    );

    const windScale = 0.008;
    this.wind.set(
      clamp(context.focusVelocity.x * windScale, -0.18, 0.18),
      clamp(context.focusVelocity.y * windScale, -0.18, 0.18),
    );

    this.garden.setState({
      blooms: this.blooms,
      detail: this.detail,
      push: this.push,
      grow: this.grow,
      wind: this.wind,
    });

    this.petalBurst *= Math.exp(-dt / 0.9);
    this.petals.setBurst(
      Math.min(1, this.petalBurst + this.release * 0.45 + this.push * 0.55) *
        body,
    );
    this.vines.setFieldScale(this.grow);

    this.garden.update(context);
    this.petals.update(context);
    this.vines.update(context);
    this.dust.update(context);
    this.mist.update(context);
    this.backdrop.update(context);
    this.bokeh.update(context);
  }

  onOpen(): void {
    this.petalBurst = 1;
    this.dust.burst(this.lastCenter, 120);
  }

  onPush(): void {
    this.petalBurst = 1;
    this.dust.burst(this.lastCenter, 160);
  }

  onSwipe(gesture: SwipeGesture): void {
    this.petalBurst = 1;
    this.dust.emitPath(gesture.center, gesture.velocity, gesture.speed);
  }

  onFist(): void {
    this.petalBurst = 0;
  }

  reset(): void {
    this.assembly = 1;
    this.gather = 0;
    this.release = 0;
    this.spread = 0;
    this.push = 0;
    this.detail = 0.42;
    this.grow = 1;
    this.wind.set(0, 0);
    this.blooms.fill(0.3);
    this.dust.clear();
    this.petalBurst = 0;
    this.petals.setBurst(0);
  }

  resize(aspect: number, pixelRatio: number): void {
    this.backdrop.resize(aspect, pixelRatio);
    this.bokeh.resize(aspect, pixelRatio);
    this.mist.resize(aspect, pixelRatio);
    this.garden.resize(aspect, pixelRatio);
    this.vines.resize(aspect, pixelRatio);
    this.dust.resize(aspect, pixelRatio);
  }

  dispose(): void {
    for (const layer of this.layers) {
      layer.dispose();
    }
  }
}
