attribute float aPhase;
attribute float aSpeed;
attribute float aOrbitRadius;
attribute float aDepth;
attribute float aSize;
attribute float aSeed;
attribute float aGoldMix;
attribute float aSpark;
attribute float aStretch;

uniform vec3 uCenter;
uniform float uTime;
uniform float uIntensity;
uniform float uOpacity;
uniform float uPixelRatio;
uniform vec3 uCold;
uniform vec3 uGold;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vSpark;
varying float vStretch;

void main() {
  float angle = aPhase + uTime * (0.35 + aSpeed);
  vec3 worldPosition = uCenter + vec3(
    cos(angle) * aOrbitRadius,
    sin(angle) * aOrbitRadius * 0.82,
    aDepth
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.6, 1.6);
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    (0.5 + uIntensity * 1.1);
  gl_PointSize *= particleForceScale(aSeed);

  float twinkle = 0.66 + 0.34 * sin(uTime * (0.8 + aSeed) + aSeed * 17.0);

  vColor = mix(uCold, uGold, aGoldMix);
  vAlpha =
    (0.08 + uIntensity * 0.92) *
    twinkle *
    uOpacity *
    (0.55 + aSpark * 0.65);
  vSeed = aSeed;
  vSpark = aSpark;
  vStretch = aStretch;
}
