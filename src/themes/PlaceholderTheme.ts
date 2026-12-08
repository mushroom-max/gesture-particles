import type { ThemeId } from '../config';
import type { FieldContext, ParticleLayer } from '../particles/types';
import { StardustLayer } from '../particles/StardustLayer';
import type { ParticleTheme, ThemeView } from './Theme';
import { SWORD_FOG_TIERS } from './SwordFogTiers';

export class PlaceholderTheme implements ParticleTheme {
  readonly layers: ParticleLayer[];

  private readonly fog: StardustLayer;

  constructor(
    readonly id: ThemeId,
    view: ThemeView,
  ) {
    this.fog = new StardustLayer(
      view,
      view.pixelRatio,
      0x83b31f,
      SWORD_FOG_TIERS,
    );
    this.layers = [this.fog];
  }

  update(context: FieldContext): void {
    this.fog.update(context);
  }

  resize(aspect: number, pixelRatio: number): void {
    this.fog.resize(aspect, pixelRatio);
  }

  dispose(): void {
    this.fog.dispose();
  }
}
