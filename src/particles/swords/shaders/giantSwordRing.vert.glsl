attribute float aSize;
attribute float aSeed;
attribute float aTint;

uniform float uPixelRatio;
uniform float uRadius;
uniform float uOpacity;
uniform float uTime;
uniform vec3 uGold;
uniform vec3 uSilver;
uniform vec3 uCold;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec3 worldPosition = vec3(
    position.xy * uRadius,
    position.z * (0.6 + uRadius * 0.16)
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.5, 1.7);
  gl_PointSize = aSize * uPixelRatio * depthScale;
  gl_PointSize *= particleForceScale(aSeed);

  vec3 color = mix(uGold, uSilver, aTint * 0.55);
  color = mix(color, uCold, aTint * 0.2);

  vColor = color;
  vAlpha =
    uOpacity *
    (0.55 + 0.45 * sin(uTime * 3.0 + aSeed * 31.0)) *
    (0.45 + aTint * 0.6);
  vSeed = aSeed;
}
