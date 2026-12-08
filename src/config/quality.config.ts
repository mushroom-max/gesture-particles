export type QualityId = 'high' | 'medium' | 'low';

export interface QualityPreset {
  readonly id: QualityId;
  readonly maxPixelRatio: number;
  /** 前景特效、近景星尘和拖尾的粒子密度。 */
  readonly particleDensity: number;
  /** 中景/背景雾的密度。手机上会明显降低。 */
  readonly backgroundDensity: number;
  /** 最远层星尘的密度。手机主要削减这一层。 */
  readonly farDensity: number;
  readonly bloom: {
    readonly strength: number;
    readonly radius: number;
    readonly threshold: number;
  };
}

export const QUALITY_OPTIONS = [
  { id: 'high', label: '高' },
  { id: 'medium', label: '中' },
  { id: 'low', label: '低' },
] as const;

export const QUALITY_STORAGE_KEY = 'gesture-particles:quality';

export const QUALITY_PRESETS: Record<QualityId, QualityPreset> = {
  high: {
    id: 'high',
    maxPixelRatio: 1.75,
    particleDensity: 1,
    backgroundDensity: 1,
    farDensity: 1,
    bloom: { strength: 0.7, radius: 0.46, threshold: 0.12 },
  },
  medium: {
    id: 'medium',
    maxPixelRatio: 1.5,
    particleDensity: 0.86,
    backgroundDensity: 0.62,
    farDensity: 0.34,
    bloom: { strength: 0.6, radius: 0.4, threshold: 0.14 },
  },
  low: {
    id: 'low',
    maxPixelRatio: 1,
    particleDensity: 0.56,
    backgroundDensity: 0.36,
    farDensity: 0.2,
    bloom: { strength: 0.5, radius: 0.32, threshold: 0.16 },
  },
};

/**
 * 默认档位：桌面高档，手机中档。
 * 地址 ?quality=high|medium|low 优先级最高；其次是用户手动选择并缓存的档位。
 */
export function resolveInitialQuality(
  search: string = window.location.search,
): QualityId {
  const requested = new URLSearchParams(search).get('quality');

  if (requested !== null && isQualityId(requested)) {
    return requested;
  }

  try {
    const stored = window.localStorage.getItem(QUALITY_STORAGE_KEY);

    if (stored !== null && isQualityId(stored)) {
      return stored;
    }
  } catch {
    // Safari 隐私模式或存储被禁用时忽略缓存。
  }

  return isMobileDevice() ? 'medium' : 'high';
}

export function getQualityPreset(id: QualityId): QualityPreset {
  return QUALITY_PRESETS[id];
}

export function saveQualityOverride(id: QualityId): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, id);
  } catch {
    // 忽略存储失败，本次会话仍然生效。
  }
}

/**
 * 手机/平板识别。
 * iPadOS 13+ 默认伪装成 Macintosh，所以额外用 touch points 判断。
 */
export function isMobileDevice(): boolean {
  const userAgentData = (
    navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  ).userAgentData;

  if (userAgentData?.mobile) {
    return true;
  }

  const ua = navigator.userAgent;

  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua)) {
    return true;
  }

  return /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
}

export function isQualityId(
  value: string | null | undefined,
): value is QualityId {
  return value === 'high' || value === 'medium' || value === 'low';
}
