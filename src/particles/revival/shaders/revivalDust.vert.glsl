attribute float aLife;
attribute float aSize;
attribute float aSeed;
attribute float aTint;

uniform float uPixelRatio;
uniform vec3 uGreen;
uniform vec3 uCream;
uniform vec3 uGold;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.5);
  gl_PointSize = aSize * uPixelRatio * depthScale * (0.6 + 0.4 * aLife);
  gl_PointSize *= particleForceScale(aSeed);

  vec3 color = mix(uGreen, uCream, aTint);
  color = mix(color, uGold, step(0.86, aTint) * 0.35);

  vColor = color;
  vAlpha = pow(clamp(aLife, 0.0, 1.0), 1.2) * 0.82;
  vSeed = aSeed;
}
