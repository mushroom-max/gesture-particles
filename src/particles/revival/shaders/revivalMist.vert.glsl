attribute float aSize;
attribute float aPhase;
attribute float aRise;
attribute float aSway;
attribute float aSeed;
attribute float aColorMix;
attribute float aOpacity;
attribute float aDepthFactor;

uniform float uTime;
uniform float uPixelRatio;
uniform float uAspect;
uniform float uTanHalfFov;
uniform float uCameraZ;
uniform vec2 uParallax;
uniform vec3 uGreen;
uniform vec3 uCream;
uniform float uOpacity;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  float ny = -1.0 + mod(position.y + uTime * aRise + aPhase, 2.0);
  float halfHeight = uTanHalfFov * (uCameraZ - position.z);
  vec3 worldPosition = vec3(
    position.x * halfHeight * uAspect,
    ny * halfHeight,
    position.z
  );

  worldPosition.x += sin(uTime * 0.08 + aPhase * 6.28318) * aSway;
  worldPosition.xy += uParallax * aDepthFactor;

  float edge =
    smoothstep(-1.0, -0.82, ny) *
    (1.0 - smoothstep(0.82, 1.0, ny));

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.5);
  gl_PointSize = aSize * uPixelRatio * depthScale;
  gl_PointSize *= particleForceScale(aSeed);

  float shimmer = 0.8 + 0.2 * sin(uTime * 0.16 + aSeed * 15.0);
  vAlpha = uOpacity * aOpacity * edge * shimmer;
  vColor = mix(uGreen, uCream, aColorMix);
  vSeed = aSeed;
}
