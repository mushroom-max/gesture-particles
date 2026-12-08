import { Vector3 } from 'three';
import type { FieldContext, ParticleLayer } from '../particles/types';
import { expSmooth, clamp } from '../utils/math';
import { BackdropLayer } from '../particles/BackdropLayer';
import { BokehLayer } from '../particles/BokehLayer';
import { StardustLayer } from '../particles/StardustLayer';
import { GiantSwordLayer } from '../particles/swords/GiantSwordLayer';
import { SwordCoreLayer } from '../particles/swords/SwordCoreLayer';
import { SwordFlockLayer } from '../particles/swords/SwordFlockLayer';
import { SwordFormationLayer } from '../particles/swords/SwordFormationLayer';
import { SwordQiLayer } from '../particles/swords/SwordQiLayer';
import {
  BLOOM_LAYER,
  type ParticleTheme,
  type SwipeGesture,
  type ThemeGrading,
  type ThemeView,
} from './Theme';
import { SWORD_FOG_TIERS } from './SwordFogTiers';

const SCATTER_DURATION = 1.15;
const MODE_BY_FINGER = [0, 1, 2, 3, 5] as const;
const STORM_MODE = 5;

export class SwordsTheme implements ParticleTheme {
  readonly id = 'swords';
  readonly layers: ParticleLayer[];
  readonly grading: ThemeGrading = {
    exposure: 1.03,
    bloomStrength: 0.76,
    bloomRadius: 0.5,
    bloomThreshold: 0.1,
    vignette: 0.4,
    aberration: 0.0019,
    grain: 0.011,
    accent: '#ffe3b2',
    cameraDrift: 0.018,
  };

  private readonly backdrop: BackdropLayer;
  private readonly bokeh: BokehLayer;
  private readonly fog: StardustLayer;
  private readonly flock: SwordFlockLayer;
  private readonly formation: SwordFormationLayer;
  private readonly giant: GiantSwordLayer;
  private readonly core: SwordCoreLayer;
  private readonly qi: SwordQiLayer;

  private readonly lastCenter = new Vector3();
  private readonly monumentPosition = new Vector3(0.78, -1.25, -2.2);
  private assembly = 1;
  private radiusScale = 1;
  private spinAngle = 0;
  private spinSpeed = 0.28;
  private gather = 0;
  private spreadScale = 1;
  private push = 0;
  private detail = 0.42;
  private coreStrength = 0.18;
  private formationOpacity = 1;
  private flockBoost = 0;
  private scatter = 0;
  private scatterRemaining = 0;
  private modeA = 0;
  private modeB = 0;
  private morph = 0;
  private fingerMode = 0;
  private stormUntil = 0;
  private time = 0;

  constructor(view: ThemeView) {
    this.backdrop = new BackdropLayer(view, {
      colorA: '#031117',
      colorB: '#1c4a55',
      accent: '#7f9fa1',
      pattern: 'ink',
      intensity: 0.9,
      opacity: 0.36,
    });
    this.bokeh = new BokehLayer(
      view,
      view.pixelRatio,
      {
        colorA: '#4b7d86',
        colorB: '#9db4ad',
        accent: '#e4c98d',
      },
      0x5a1c93,
    );
    this.fog = new StardustLayer(
      view,
      view.pixelRatio,
      0x4c9a2f,
      SWORD_FOG_TIERS,
    );
    this.flock = new SwordFlockLayer(view.pixelRatio, view.density);
    this.formation = new SwordFormationLayer(view.pixelRatio, view.density);
    this.giant = new GiantSwordLayer(
      view.pixelRatio,
      view.density,
      view.requestShake,
    );
    // 远景剑碑：给剑阵一个尺度参照，也让静止画面有“主角”。
    this.giant.setIdleMonument(
      1,
      0.18,
      this.monumentPosition,
      0.66,
      -0.52,
    );
    this.core = new SwordCoreLayer(view.pixelRatio, view.density);
    this.qi = new SwordQiLayer(view.density);

    this.core.object.layers.set(BLOOM_LAYER);

    this.layers = [
      this.backdrop,
      this.bokeh,
      this.fog,
      this.flock,
      this.formation,
      this.core,
      this.qi,
      this.giant,
    ];
  }

  setAssembly(progress: number): void {
    this.assembly = clamp(progress, 0, 1);
  }

  update(context: FieldContext): void {
    const dt = context.delta;
    const body = this.assembly;
    this.time = context.time;
    this.lastCenter.copy(context.focus);

    if (this.stormUntil > 0 && this.time >= this.stormUntil) {
      this.stormUntil = 0;
      this.beginMode(this.fingerMode);
    }

    const open = context.hand.openness;
    const push = context.hand.push;
    const handSpread = context.hand.fingerSpread;

    this.gather = expSmooth(
      this.gather,
      context.gesture === 'gather' ? 1 : 0,
      dt,
      0.16,
    );
    this.spreadScale = expSmooth(
      this.spreadScale,
      (context.gesture === 'spread' ? 1.34 : 1) + handSpread * 0.12,
      dt,
      0.26,
    );
    this.push = expSmooth(this.push, push, dt, 0.12);
    this.detail = expSmooth(
      this.detail,
      clamp(
        0.4 +
          push * 0.52 +
          (context.gesture === 'release' ? 0.12 : 0) +
          (context.hand.fingerCount > 0 ? 0.05 : 0) +
          handSpread * 0.06,
        0.4,
        1,
      ),
      dt,
      0.2,
    );
    this.flockBoost = expSmooth(
      this.flockBoost,
      context.gesture === 'swipe' ? 1 : 0,
      dt,
      0.22,
    );

    if (this.scatterRemaining > 0) {
      this.scatterRemaining -= dt;
      this.scatter = 1;
    } else {
      this.scatter = expSmooth(this.scatter, 0, dt, 0.32);
    }

    const radiusTarget =
      this.spreadScale *
      (1 - this.gather * 0.26) *
      (1 + this.push * 0.08);
    this.radiusScale = expSmooth(this.radiusScale, radiusTarget, dt, 0.16);

    const spinTarget =
      0.28 +
      this.gather * 1.85 +
      (this.stormUntil > 0 ? 1.9 : 0) +
      this.flockBoost * 0.8;
    this.spinSpeed = expSmooth(this.spinSpeed, spinTarget, dt, 0.28);
    this.spinAngle += this.spinSpeed * dt;

    this.coreStrength = expSmooth(
      this.coreStrength,
      0.1 + this.gather * 0.58 + this.push * 0.4 + open * 0.12,
      dt,
      0.16,
    );
    this.formationOpacity = expSmooth(
      this.formationOpacity,
      this.stormUntil > 0 ? 0.82 : 1,
      dt,
      0.25,
    );

    if (this.morph < 1) {
      this.morph = Math.min(1, this.morph + dt / 0.55);
    } else if (this.modeA !== this.modeB) {
      this.modeA = this.modeB;
      this.morph = 0;
    }

    this.formation.setState({
      center: context.focus,
      radiusScale: this.radiusScale,
      spinAngle: this.spinAngle + context.hand.palmAngle * 0.45,
      scatter: this.scatter,
      opacity: this.formationOpacity * body,
      gather: this.gather,
      spread: this.spreadScale,
      push: this.push,
      detail: this.detail,
      modeA: this.modeA,
      modeB: this.modeB,
      morph: this.morph,
    });

    this.flock.setState(
      (0.36 + this.flockBoost * 0.14) * body,
      this.flockBoost * body,
      this.detail,
    );

    this.core.setState(context.focus, this.coreStrength * body, 1);
    this.giant.setIdleMonument(
      body,
      0.18 * body,
      this.monumentPosition,
      0.66,
      -0.52,
    );

    this.formation.update(context);
    this.flock.update(context);
    this.core.update(context);
    this.giant.update(context);
    this.qi.update(context);
    this.fog.update(context);
    this.backdrop.update(context);
    this.bokeh.update(context);
  }

  onFist(): void {
    this.scatterRemaining = 0;
    this.scatter = 0;
  }

  onOpen(): void {
    this.scatterRemaining = SCATTER_DURATION;
    this.scatter = 1;
    this.stormUntil = this.time + 1.35;
    this.beginMode(STORM_MODE);
    this.qi.emitDebris(this.lastCenter, 1.8 * this.radiusScale, 80);
    this.flockBoost = 1;
  }

  onPush(): void {
    this.giant.trigger();
    this.qi.emitDebris(this.lastCenter, 2.2, 70);
    this.flockBoost = Math.max(this.flockBoost, 0.8);
  }

  onSwipe(gesture: SwipeGesture): void {
    this.qi.emitArc(gesture.center, gesture.velocity, gesture.speed);
    this.flockBoost = Math.max(this.flockBoost, 0.65);
  }

  onFingerCountChange(count: number): void {
    if (count >= 1 && count <= 5) {
      this.fingerMode = MODE_BY_FINGER[count - 1];
      this.stormUntil = 0;
      this.beginMode(this.fingerMode);
    }
  }

  reset(): void {
    this.assembly = 1;
    this.scatterRemaining = 0;
    this.scatter = 0;
    this.spinAngle = 0;
    this.spinSpeed = 0.28;
    this.radiusScale = 1;
    this.gather = 0;
    this.spreadScale = 1;
    this.push = 0;
    this.detail = 0.42;
    this.coreStrength = 0.18;
    this.formationOpacity = 1;
    this.lastCenter.set(0, 0, 0);
    this.modeA = 0;
    this.modeB = 0;
    this.morph = 0;
    this.fingerMode = 0;
    this.stormUntil = 0;
    this.qi.clear();
  }

  resize(aspect: number, pixelRatio: number): void {
    this.backdrop.resize(aspect, pixelRatio);
    this.bokeh.resize(aspect, pixelRatio);
    this.fog.resize(aspect, pixelRatio);
    this.flock.resize(aspect, pixelRatio);
    this.formation.resize(aspect, pixelRatio);
    this.core.resize(aspect, pixelRatio);
    this.giant.resize(aspect, pixelRatio);
  }

  dispose(): void {
    for (const layer of this.layers) {
      layer.dispose();
    }
  }

  private beginMode(next: number): void {
    if (next === this.modeB) {
      return;
    }

    this.modeA = this.modeB;
    this.modeB = next;
    this.morph = 0;
  }
}
