uniform sampler2D uParticleTexture;

/**
 * 统一粒子精灵：离屏 Canvas 生成的径向渐变。
 * centered 是 [-1, 1] 的局部坐标，兼容拉伸/旋转后的点。
 */
float particleTextureAlpha(vec2 centered) {
  vec2 uv = clamp(centered * 0.5 + 0.5, 0.0, 1.0);
  return texture2D(uParticleTexture, uv).a;
}
