uniform float uForce;

/**
 * 手势力度的视觉响应：0 时保持原尺寸，1 时按粒子种子放大 1.3–1.8 倍。
 * 只影响视觉尺寸，不参与任何手势判定。
 */
float particleForceScale(float seed) {
  return 1.0 + clamp(uForce, 0.0, 1.0) * (0.3 + 0.5 * clamp(seed, 0.0, 1.0));
}
