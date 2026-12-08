attribute float aPhase;
attribute float aSpeed;
attribute float aOrbitRadius;
attribute float aDepth;
attribute float aSize;
attribute float aSeed;
attribute float aWhiteMix;

uniform vec3 uCenter;
uniform float uTime;
uniform float uIntensity;
uniform float uOpacity;
uniform float uPixelRatio;
uniform vec3 uCyan;
uniform vec3 uWhite;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  float angle = aPhase + uTime * (0.6 + aSpeed);
  vec3 worldPosition = uCenter + vec3(
    cos(angle) * aOrbitRadius,
    sin(angle) * aOrbitRadius * 0.82,
    aDepth
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.6, 1.5);
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    (0.55 + uIntensity * 0.9);
  gl_PointSize *= particleForceScale(aSeed);

  vColor = mix(uCyan, uWhite, aWhiteMix);
  vAlpha =
    (0.16 + uIntensity * 0.84) *
    uOpacity *
    (0.68 + 0.32 * sin(uTime * 1.4 + aSeed * 17.0));
  vSeed = aSeed;
}
