import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  SRGBColorSpace,
} from 'three';
import particleForceGlsl from './shaders/particleForce.glsl?raw';
import particleSpriteGlsl from './shaders/particleSprite.glsl?raw';

/**
 * 所有点粒子共用一张径向渐变精灵：
 * 中心纯白不透明，向外平滑衰减，到边缘完全透明。
 * 用离屏 Canvas 生成，避免外部图片依赖。
 */
function createParticleTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('无法创建粒子纹理画布。');
  }

  const center = size / 2;
  const gradient = context.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    center,
  );

  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.18, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.84)');
  gradient.addColorStop(0.68, 'rgba(255, 255, 255, 0.3)');
  gradient.addColorStop(0.86, 'rgba(255, 255, 255, 0.07)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return texture;
}

export const PARTICLE_TEXTURE = createParticleTexture();

/** 多个材质共享同一个 uniform 对象，场景里只更新一次。 */
export const PARTICLE_TEXTURE_UNIFORM = { value: PARTICLE_TEXTURE };
export const PARTICLE_FORCE_UNIFORM = { value: 0 };

export function particleUniforms(): {
  uParticleTexture: { value: CanvasTexture };
  uForce: { value: number };
} {
  return {
    uParticleTexture: PARTICLE_TEXTURE_UNIFORM,
    uForce: PARTICLE_FORCE_UNIFORM,
  };
}

/** 给点粒子着色器统一注入纹理与力度函数。 */
export function composeParticleShaders(
  vertexShader: string,
  fragmentShader: string,
  noiseSource?: string,
): { vertexShader: string; fragmentShader: string } {
  return {
    vertexShader: `${particleForceGlsl}\n${vertexShader}`,
    fragmentShader: `${particleSpriteGlsl}\n${
      noiseSource ? `${noiseSource}\n` : ''
    }${fragmentShader}`,
  };
}
