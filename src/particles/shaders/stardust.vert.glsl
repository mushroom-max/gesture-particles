attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aDrift;
attribute float aSeed;
attribute float aColorMix;

uniform float uTime;
uniform float uPixelRatio;
uniform float uAspect;
uniform float uTanHalfFov;
uniform float uCameraZ;
uniform float uDepthFactor;
uniform vec2 uParallax;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;

varying float vOpacity;
varying float vSeed;
varying vec3 vColor;

void main() {
  float halfHeight = uTanHalfFov * (uCameraZ - position.z);
  vec3 worldPosition = vec3(
    position.x * halfHeight * uAspect,
    position.y * halfHeight,
    position.z
  );

  float t = uTime * aSpeed + aPhase;
  worldPosition.x += sin(t) * aDrift;
  worldPosition.y += cos(t * 0.77 + aPhase) * aDrift * 0.7;
  worldPosition.z += sin(t * 0.53 + aPhase) * aDrift * 0.2;
  worldPosition.xy += uParallax * uDepthFactor;

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.5);
  gl_PointSize = aSize * uPixelRatio * depthScale;
  gl_PointSize *= particleForceScale(aSeed);

  vOpacity = uOpacity * (0.78 + 0.22 * sin(t * 0.9 + aSeed * 6.28318));
  vColor = mix(uColorA, uColorB, aColorMix);
  vSeed = aSeed;
}
