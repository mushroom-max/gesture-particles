import type { ThemeId } from '../config';
import { InterstellarTheme } from './InterstellarTheme';
import { PlaceholderTheme } from './PlaceholderTheme';
import { RevivalTheme } from './RevivalTheme';
import { SwordsTheme } from './SwordsTheme';
import type { ParticleTheme, ThemeView } from './Theme';

export function createTheme(id: ThemeId, view: ThemeView): ParticleTheme {
  if (id === 'swords') {
    return new SwordsTheme(view);
  }

  if (id === 'revival') {
    return new RevivalTheme(view);
  }

  if (id === 'interstellar') {
    return new InterstellarTheme(view);
  }

  return new PlaceholderTheme(id, view);
}

export type { ParticleTheme, ThemeView, SwipeGesture } from './Theme';
export { BLOOM_LAYER } from './Theme';
