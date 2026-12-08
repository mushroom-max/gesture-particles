import type { Texture } from 'three';
import type { PortraitSegmentationConfig } from '../config';

/**
 * 人像分割的预留接口。
 *
 * 当前阶段固定关闭，不加载任何额外模型，也不会创建遮罩纹理。
 * 后续接入 Selfie Segmentation 时，这里返回一个带 maskTexture 的实现；
 * 粒子合成阶段只需用遮罩降低人脸区域的亮度即可，不需要改主题类。
 */
export interface PortraitMaskProvider {
  readonly enabled: boolean;
  readonly maskTexture: Texture | null;
  update(timestampMs: number): void;
  dispose(): void;
}

const disabledProvider: PortraitMaskProvider = {
  enabled: false,
  maskTexture: null,
  update() {},
  dispose() {},
};

export function createPortraitMaskProvider(
  config: PortraitSegmentationConfig,
): PortraitMaskProvider {
  if (!config.enabled || config.provider === 'none') {
    return disabledProvider;
  }

  // 预留：未来在这里初始化人像分割模型。
  return disabledProvider;
}
