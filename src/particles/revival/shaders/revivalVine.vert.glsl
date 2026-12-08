attribute float aAlpha;
attribute float aSize;
attribute float aSeed;
attribute float aColorMix;

uniform float uPixelRatio;
uniform vec3 uGreen;
uniform vec3 uCream;
uniform float uOpacity;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.5);
  gl_PointSize = aSize * uPixelRatio * depthScale;
  gl_PointSize *= particleForceScale(aSeed);

  vColor = mix(uGreen, uCream, aColorMix);
  vAlpha = aAlpha * uOpacity;
  vSeed = aSeed;
}
