attribute float aLife;
attribute float aSize;
attribute float aSeed;
attribute float aTint;

uniform float uPixelRatio;
uniform vec3 uBlue;
uniform vec3 uPurple;
uniform vec3 uCyan;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.5);
  gl_PointSize = aSize * uPixelRatio * depthScale * (0.6 + 0.4 * aLife);
  gl_PointSize *= particleForceScale(aSeed);

  vec3 color = mix(uBlue, uPurple, aTint);
  color = mix(color, uCyan, step(0.9, aTint) * 0.4);

  vColor = color;
  vAlpha = pow(clamp(aLife, 0.0, 1.0), 1.3) * 0.88;
  vSeed = aSeed;
}
