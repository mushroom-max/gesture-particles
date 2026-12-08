attribute vec3 aOffset;
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute vec3 aColor;
attribute float aOpacity;
attribute float aSeed;

uniform float uTime;
uniform float uPixelRatio;
uniform vec2 uParallax;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  float t = uTime * aSpeed + aPhase;
  vec3 worldPosition = aOffset;
  worldPosition.x += sin(t) * 0.035;
  worldPosition.y += cos(t * 0.73 + aPhase) * 0.026;
  worldPosition.xy += uParallax * (0.55 + aSeed * 0.5);

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.8);
  mvPosition.xy += position.xy * aSize * depthScale;
  gl_Position = projectionMatrix * mvPosition;

  vUv = position.xy + 0.5;
  vColor = aColor;
  vAlpha = aOpacity * (0.72 + 0.28 * sin(t * 0.6 + aSeed * 12.0));
  vSeed = aSeed;
}
