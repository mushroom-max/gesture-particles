export const SCENE_MODES = [
  { id: 'virtual', label: '虚拟 3D 场景' },
  { id: 'live', label: '实拍叠加' },
] as const;

export type SceneModeId = (typeof SCENE_MODES)[number]['id'];

export const THEME_OPTIONS = [
  { id: 'swords', label: '万剑归宗' },
  { id: 'revival', label: '万物复苏' },
  { id: 'interstellar', label: '星际穿越' },
] as const;

export type ThemeId = (typeof THEME_OPTIONS)[number]['id'];

// 首屏先展示完整的粒子世界；实拍叠加作为第二入口。
export const DEFAULT_SCENE_MODE: SceneModeId = 'virtual';
export const DEFAULT_THEME: ThemeId = 'swords';

export const GESTURE_HINTS_STORAGE_KEY = 'gesture-particles:gesture-hints';
export const SCENE_MODE_STORAGE_KEY = 'gesture-particles:scene-mode';
export const THEME_STORAGE_KEY = 'gesture-particles:theme';

export function isSceneModeId(value: string | null | undefined): value is SceneModeId {
  return SCENE_MODES.some((mode) => mode.id === value);
}

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return THEME_OPTIONS.some((theme) => theme.id === value);
}

export function readStoredSceneMode(): SceneModeId | null {
  try {
    const value = window.localStorage.getItem(SCENE_MODE_STORAGE_KEY);
    return isSceneModeId(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveSceneMode(mode: SceneModeId): void {
  try {
    window.localStorage.setItem(SCENE_MODE_STORAGE_KEY, mode);
  } catch {
    // 隐私模式下只保留本次会话。
  }
}

export function readStoredTheme(): ThemeId | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: ThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // 隐私模式下只保留本次会话。
  }
}
