attribute float aLife;
attribute float aSize;
attribute float aSeed;
attribute float aTint;

uniform float uPixelRatio;

varying float vLife;
varying float vSeed;
varying float vTint;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.5);
  gl_PointSize = aSize * uPixelRatio * depthScale * (0.5 + 0.5 * aLife);
  gl_PointSize *= particleForceScale(aSeed);

  vLife = aLife;
  vSeed = aSeed;
  vTint = aTint;
}
