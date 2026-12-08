export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PortraitSegmentationConfig {
  enabled: boolean;
  /** 预留实现选择；当前只用 'none'，不加载任何分割模型。 */
  provider: 'none' | 'selfie';
}

export const LIVE_CONFIG = {
  /** 实拍叠加时的粒子场缩放，配合适配竖屏的宽度系数使用。 */
  fieldScale: 0.86,
  /** 粒子像素尺寸收敛比例。 */
  particleSizeScale: 0.9,
  /** 画布整体透明度，避免盖住人。 */
  particleOpacity: 0.88,
  /** 实拍模式下 Bloom 强度的额外比例。 */
  bloomScale: 0.9,
  /** 焦点距离屏幕安全区的最小留白（视口比例），同时给特效本身留出展开空间。 */
  safeMargin: {
    top: 0.12,
    right: 0.08,
    bottom: 0.17,
    left: 0.08,
  },
  /** 竖屏时进一步收紧粒子场，避免横向被裁切。 */
  portraitReferenceAspect: 1.2,
  portraitMinFactor: 0.62,
  portraitSegmentation: {
    enabled: false,
    provider: 'none',
  } satisfies PortraitSegmentationConfig,
} as const;
